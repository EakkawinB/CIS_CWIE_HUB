from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func
from sqlalchemy.orm import Session
from typing import Optional

from app.database import get_db
from app.models.student import Student
from app.models.staff import Staff
from app.models.advisor import Advisor
from app.models.mentor import Mentor
from app.models.user import User

from app.schemas.auth import OTPRequest, OTPVerify

from app.services.otp_service import create_otp, verify_otp, EmailDeliveryError
from app.core.security import create_access_token
from app.core.dependencies import get_current_user
from app.core.rate_limit import (
    RateLimitBackendUnavailable,
    RedisFixedWindowLimiter,
)
from app.core.redis import RedisUnavailableError
from app.core.rbac import (
    ROLE_ADMIN,
    ROLE_ADVISOR,
    ROLE_MENTOR,
    ROLE_STAFF,
    ROLE_STUDENT,
    normalize_role,
    permissions_for_role,
)


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


# Shared Redis counters: every worker/host sees the same budget.
# request-otp: 5 per IP per 15 min + 3 per email per hour.
# verify-otp: 10 per email per 15 min (typos do not lock a user out for long).
_REQUEST_OTP_IP_LIMITER = RedisFixedWindowLimiter(
    limit=5, window_seconds=15 * 60, prefix="auth:request-otp:ip"
)
_REQUEST_OTP_EMAIL_LIMITER = RedisFixedWindowLimiter(
    limit=3, window_seconds=60 * 60, prefix="auth:request-otp:email"
)
_VERIFY_OTP_EMAIL_LIMITER = RedisFixedWindowLimiter(
    limit=10, window_seconds=15 * 60, prefix="auth:verify-otp:email"
)

_AUTH_UNAVAILABLE = (
    "ระบบยืนยันตัวตนไม่พร้อมใช้งานชั่วคราว กรุณาลองใหม่ภายหลัง"
)


async def _enforce_rate_limit(limiter, key: str) -> None:
    """Apply one Redis-backed limit; Redis failure fails closed with 503."""
    try:
        retry_after = await limiter.retry_after(key)
    except RateLimitBackendUnavailable as exc:
        raise HTTPException(
            status_code=503, detail=_AUTH_UNAVAILABLE
        ) from exc
    if retry_after is not None:
        raise HTTPException(
            status_code=429,
            detail="คำขอมากเกินไป กรุณาลองใหม่ภายหลัง",
            headers={"Retry-After": str(retry_after)},
        )


def _profile_for_role(db: Session, role: str, user: User):
    """
    หา profile row ของ role ที่ระบุจาก user ที่ login อยู่
    ใช้ user_id เป็นหลัก และ fallback เป็น email สำหรับนักศึกษา
    """
    if role == ROLE_STUDENT:
        student = db.query(Student).filter(
            Student.user_id == user.user_id
        ).first()
        if student is None:
            student = db.query(Student).filter(
                Student.email == user.email
            ).first()
        return student

    if role == ROLE_ADVISOR:
        return db.query(Advisor).filter(
            Advisor.user_id == user.user_id
        ).first()

    if role == ROLE_MENTOR:
        return db.query(Mentor).filter(
            Mentor.user_id == user.user_id
        ).first()

    if role == ROLE_STAFF:
        return db.query(Staff).filter(
            Staff.user_id == user.user_id
        ).first()

    return None


def _profile_id(role: str, profile) -> Optional[str]:
    """คืนค่า profile_id ที่ใช้เป็น JWT subject ของแต่ละ role"""
    if role == ROLE_STUDENT:
        student_code = getattr(profile, "student_id", None)
        if student_code:
            return str(student_code)
        return str(profile.id)

    if role == ROLE_ADVISOR:
        return str(profile.advisor_id)

    if role == ROLE_MENTOR:
        return str(profile.mentor_id)

    if role == ROLE_STAFF:
        return str(profile.staff_id)

    return None


def _normalize_email(email: str) -> str:
    """ปรับรูปแบบอีเมลก่อนจับคู่กับ DB (ตัดช่องว่าง + ไม่สนตัวพิมพ์)"""
    return (email or "").strip().lower()


def _user_exists(email: str, db: Session) -> bool:
    """เช็คว่ามีอีเมลนี้ลงทะเบียนใน users หรือไม่ (ไม่สน is_active)"""
    needle = _normalize_email(email)
    if not needle:
        return False
    return db.query(User).filter(func.lower(User.email) == needle).first() is not None


def _lookup_role(email: str, db: Session) -> Optional[tuple[str, str]]:
    """
    หา role และ profile_id จาก email

    role มาจาก users.role ซึ่งเป็นแหล่งข้อมูลฝั่ง server ที่เชื่อถือได้
    (ไม่รับ role จาก client) และถูก normalize เพื่อรองรับข้อมูลเดิม
    return (role, profile_id) หรือ None ถ้าไม่เจอ
    """
    needle = _normalize_email(email)
    if not needle:
        return None

    user = db.query(User).filter(
        func.lower(User.email) == needle,
        User.is_active == True
    ).first()

    if user is None:
        return None

    role = normalize_role(user.role)
    if role is None:
        return None

    # admin ไม่มี profile table แยก ใช้ user_id เป็น subject
    if role == ROLE_ADMIN:
        return ROLE_ADMIN, str(user.user_id)

    profile = _profile_for_role(db, role, user)
    if profile is None:
        return None

    profile_id = _profile_id(role, profile)
    if profile_id is None:
        return None

    return role, profile_id


@router.post("/request-otp")
async def request_otp(
    data: OTPRequest,
    request: Request,
    db: Session = Depends(get_db)
):
    """
    ขอ OTP สำหรับการเข้าสู่ระบบ
    
    Args:
        data: OTPRequest ที่มี email
        db: Database session
    
    Returns:
        dict: ข้อมูลการส่ง OTP
    """
    email = _normalize_email(data.email)

    client_ip = request.client.host if request.client else "unknown"
    await _enforce_rate_limit(_REQUEST_OTP_IP_LIMITER, client_ip)
    await _enforce_rate_limit(_REQUEST_OTP_EMAIL_LIMITER, email)

    result = _lookup_role(email, db)

    if not result:
        # แยกให้ชัด: ไม่มีอีเมลนี้ในระบบ (404) กับ มีบัญชีแต่ไม่มีสิทธิ์ (403)
        if _user_exists(email, db):
            raise HTTPException(
                status_code=403,
                detail="ไม่มีสิทธิ์เข้าใช้งานระบบ"
            )
        raise HTTPException(
            status_code=404,
            detail="ไม่พบอีเมลนี้ในระบบ กรุณาตรวจสอบอีเมลอีกครั้ง"
        )

    role, _ = result

    try:
        otp = await create_otp(
            email=email,
            role=role,
            db=db
        )
    except EmailDeliveryError as e:
        # Resend ไม่ยอมรับคำขอส่งอีเมล: คืนค่า error ไม่ให้ frontend แจ้งว่าส่งสำเร็จ
        raise HTTPException(
            status_code=502,
            detail="ไม่สามารถส่งอีเมล OTP ได้ กรุณาลองใหม่ภายหลัง",
        ) from e
    except RedisUnavailableError as e:
        # Redis เก็บ OTP ไม่ได้: อย่าปล่อย 500 ให้ frontend เดาเอง
        raise HTTPException(
            status_code=503,
            detail=_AUTH_UNAVAILABLE,
        ) from e

    # ✓ OTP ถูกส่งผ่าน Resend API แล้ว (create_otp จะยกเลิก OTP หากส่งอีเมลล้มเหลว)

    return {
        "message": "ส่ง OTP แล้ว กรุณาตรวจสอบอีเมลของคุณ",
        "success": True,
        "role": role,
        "email": email
    }


@router.post("/verify-otp")
async def verify_otp_route(
    data: OTPVerify,
    db: Session = Depends(get_db)
):
    """
    ตรวจสอบ OTP และสร้าง JWT token
    
    Args:
        data: OTPVerify ที่มี email และ otp
        db: Database session
    
    Returns:
        dict: JWT token และข้อมูล user
    """
    email = _normalize_email(data.email)

    await _enforce_rate_limit(_VERIFY_OTP_EMAIL_LIMITER, email)

    result = _lookup_role(email, db)

    if not result:
        # แยกให้ชัด: ไม่มีอีเมลนี้ในระบบ (404) กับ มีบัญชีแต่ไม่มีสิทธิ์ (403)
        if _user_exists(email, db):
            raise HTTPException(
                status_code=403,
                detail="ไม่มีสิทธิ์เข้าใช้งานระบบ"
            )
        raise HTTPException(
            status_code=404,
            detail="ไม่พบอีเมลนี้ในระบบ กรุณาตรวจสอบอีเมลอีกครั้ง"
        )

    role, profile_id = result

    try:
        is_valid = await verify_otp(
            email=email,
            role=role,
            otp=data.otp
        )
    except RedisUnavailableError as e:
        raise HTTPException(
            status_code=503,
            detail=_AUTH_UNAVAILABLE,
        ) from e

    if not is_valid:
        raise HTTPException(
            status_code=400,
            detail="OTP ไม่ถูกต้องหรือหมดอายุแล้ว"
        )

    # สร้าง JWT token
    access_token = create_access_token(
        profile_id=profile_id,
        email=email,
        role=role
    )

    # ✓ OTP ตรวจสอบสำเร็จและสร้าง JWT แล้ว
    return {
        "message": "เข้าสู่ระบบสำเร็จ",
        "success": True,
        "access_token": access_token,
        "token_type": "bearer",
        "role": role,
        "profile_id": profile_id,
        "email": email
    }


@router.get("/me")
async def get_current_user_info(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    ดึงข้อมูล current user จาก JWT token
    
    Returns:
        dict: ข้อมูล user พร้อม role และ profile_id
    """
    return {
        "message": "ได้ข้อมูลผู้ใช้แล้ว",
        "success": True,
        "user": {
            "email": current_user.get("email"),
            "role": current_user.get("role"),
            "profile_id": current_user.get("sub"),
            # RBAC: permissions granted to the authenticated role
            "permissions": sorted(
                permissions_for_role(current_user.get("role"))
            ),
        }
    }