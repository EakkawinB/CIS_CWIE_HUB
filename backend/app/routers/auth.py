import logging
from datetime import timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from sqlalchemy import func
from sqlalchemy.orm import Session
from typing import Optional

from app.config import settings
from app.core.eligibility import refuse_unapproved, student_eligibility
from app.core.academic_year import order_by_current_academic_year
from app.database import get_db
from app.models.student import Student
from app.models.staff import Staff
from app.models.advisor import Advisor
from app.models.mentor import Mentor
from app.models.user import User

from app.schemas.auth import OTPRequest, OTPVerify, SwitchRoleRequest

from app.services.otp_service import (
    EmailDeliveryError,
    OTPLockedError,
    create_otp,
    get_attempts_remaining,
    get_lock_ttl,
    record_failed_attempt,
    verify_otp,
)
from app.services import role_service, session_service
from app.services.audit_service import record_audit
from app.models.user_session import UserSession
from app.core import email_domains
from app.core.dependencies import get_current_user
from app.core.rate_limit import (
    RateLimitBackendUnavailable,
    RedisBurstLockLimiter,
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


logger = logging.getLogger(__name__)


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


# Shared Redis counters: every worker/host sees the same budget.
# request-otp: 300 per IP per 15 min (campus NAT) + per email OTP_REQUEST_LIMIT
# in OTP_REQUEST_WINDOW_SECONDS; the next request locks that email for
# OTP_REQUEST_LOCK_SECONDS (R18).
# verify-otp: 150 per IP per 15 min + 10 per email per 15 min.
# The per-email caps and lockout are the real guessing controls; the IP caps
# are coarse anti-DoS. Monitor real 429 rates and tune these if needed.
_REQUEST_OTP_IP_LIMITER = RedisFixedWindowLimiter(
    limit=300, window_seconds=15 * 60, prefix="auth:request-otp:ip"
)
_REQUEST_OTP_EMAIL_LIMITER = RedisBurstLockLimiter(
    limit=settings.OTP_REQUEST_LIMIT,
    window_seconds=settings.OTP_REQUEST_WINDOW_SECONDS,
    lock_seconds=settings.OTP_REQUEST_LOCK_SECONDS,
    prefix="auth:request-otp:email",
)
_VERIFY_OTP_IP_LIMITER = RedisFixedWindowLimiter(
    limit=150, window_seconds=15 * 60, prefix="auth:verify-otp:ip"
)
# Per (email, client IP): one IP cannot exhaust the budget of the real owner.
_VERIFY_OTP_EMAIL_LIMITER = RedisFixedWindowLimiter(
    limit=10, window_seconds=15 * 60, prefix="auth:verify-otp:email"
)
# Ceiling over all IPs for one email (distributed guessing).
_VERIFY_OTP_EMAIL_TOTAL_LIMITER = RedisFixedWindowLimiter(
    limit=200, window_seconds=15 * 60, prefix="auth:verify-otp:email-total"
)

_AUTH_UNAVAILABLE = (
    "ระบบยืนยันตัวตนไม่พร้อมใช้งานชั่วคราว กรุณาลองใหม่ภายหลัง"
)
_REQUEST_OTP_MESSAGE = (
    "ส่งรหัส OTP ไปที่อีเมลของคุณแล้ว "
    "หากอีเมลนี้อยู่ในระบบของเรา"
)
_OTP_INVALID_MESSAGE = "OTP ไม่ถูกต้องหรือหมดอายุแล้ว"
_OTP_LOCKED_MESSAGE = (
    "คุณป้อนรหัส OTP ผิดหลายครั้ง บัญชีนี้ถูกล็อกชั่วคราว "
    "กรุณาลองอีกครั้งภายหลัง"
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


async def _consume_request_limit(email: str):
    """Count one code request for this email, whether or not it exists.

    Counting before the account lookup keeps the numbers the same for
    unknown emails, so they reveal nothing about who is registered.
    """
    try:
        decision = await _REQUEST_OTP_EMAIL_LIMITER.hit(email)
    except RateLimitBackendUnavailable as exc:
        raise HTTPException(
            status_code=503, detail=_AUTH_UNAVAILABLE
        ) from exc
    if not decision.allowed:
        raise HTTPException(
            status_code=429,
            detail="คำขอมากเกินไป กรุณาลองใหม่ภายหลัง",
            headers={"Retry-After": str(decision.retry_after)},
        )
    return decision


async def _invalid_otp_response(email: str, client_ip: str) -> JSONResponse:
    """The uniform 400, now with the tries left and when to warn."""
    try:
        remaining = await get_attempts_remaining(email, client_ip)
    except RedisUnavailableError as e:
        raise HTTPException(
            status_code=503, detail=_AUTH_UNAVAILABLE
        ) from e
    return JSONResponse(
        status_code=400,
        content={
            "detail": _OTP_INVALID_MESSAGE,
            "attempts_remaining": remaining,
            "attempts_warning": remaining <= settings.OTP_FAIL_WARN_AT,
        },
    )


def _profile_for_role(db: Session, role: str, user: User):
    """
    หา profile row ของ role ที่ระบุจาก user ที่ login อยู่
    ใช้ user_id เป็นหลัก และ fallback เป็น email สำหรับนักศึกษา
    """
    if role == ROLE_STUDENT:
        student = order_by_current_academic_year(
            db.query(Student), Student
        ).filter(
            Student.user_id == user.user_id
        ).first()
        if student is None:
            student = order_by_current_academic_year(
                db.query(Student), Student
            ).filter(
                Student.email == user.email
            ).first()
        return student

    if role == ROLE_ADVISOR:
        return db.query(Advisor).filter(
            Advisor.user_id == user.user_id
        ).first()

    if role == ROLE_MENTOR:
        return order_by_current_academic_year(
            db.query(Mentor), Mentor
        ).filter(
            Mentor.user_id == user.user_id
        ).first()

    if role == ROLE_STAFF:
        return db.query(Staff).filter(
            Staff.user_id == user.user_id
        ).first()

    return None


def _profile_ref(db: Session, user: User, role: str) -> Optional[str]:
    """JWT subject for ``role`` of this account, or None if it has no profile."""
    if role == ROLE_ADMIN:
        # Admin has no profile table; the account id is the subject.
        return str(user.user_id)
    profile = _profile_for_role(db, role, user)
    if profile is None:
        return None
    return _profile_id(role, profile)


def _login_identity(
    db: Session, user: User, primary_role: str, primary_profile_id: str
) -> tuple[str, str, list[str]]:
    """Pick the role a new session starts in (R12: the last-used role).

    Order: roles of recent sessions (newest first), then the primary role,
    then the rest in catalogue order. A role without a usable profile is
    skipped. Returns ``(role, profile_id, all_roles)``.
    """
    roles = role_service.roles_for_user(db, user)
    if len(roles) <= 1:
        return primary_role, primary_profile_id, roles or [primary_role]

    recent = [
        row[0]
        for row in db.query(UserSession.active_role)
        .filter(UserSession.user_id == user.user_id)
        .order_by(UserSession.created_at.desc())
        .limit(20)
        .all()
    ]
    candidates: list[str] = []
    for role in [*recent, primary_role, *roles]:
        if role in roles and role not in candidates:
            candidates.append(role)
    for role in candidates:
        if role == primary_role:
            return primary_role, primary_profile_id, roles
        profile_id = _profile_ref(db, user, role)
        if profile_id is not None:
            return role, profile_id, roles
    return primary_role, primary_profile_id, roles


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

    # R11: university roles must use a university address; mentors may use
    # any address. A wrong domain is treated as "no account" (no hint given).
    if role != ROLE_MENTOR and not email_domains.is_allowed(user.email):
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


def _otp_identity(email: str, db: Session) -> Optional[tuple[str, str]]:
    """Who may sign in by e-mail OTP: ``_lookup_role`` minus the Admin switch.

    When ``OTP_INTERNAL_ENABLED`` is off, only mentors keep e-mail OTP and
    everyone else must use SSO (R11, R12 Admin). The answer to the caller is
    the same as for an unknown address.
    """
    result = _lookup_role(email, db)
    if result and not settings.OTP_INTERNAL_ENABLED and result[0] != ROLE_MENTOR:
        return None
    return result


async def _issue_code(email: str, bind) -> None:
    """Send a code if this address may sign in, after the answer has gone out.

    Looking the account up first would make the answer slower for a real
    address than for an unknown one. It runs with its own database session.
    """
    with Session(bind=bind, autoflush=False) as db:
        result = _otp_identity(email, db)
        if not result:
            return
        try:
            await create_otp(email=email, role=result[0], db=db)
        except EmailDeliveryError:
            pass  # logged, and the code withdrawn, by the sender
        except RedisUnavailableError:
            logger.error("A sign-in code could not be stored: Redis is unavailable")


@router.post("/request-otp")
async def request_otp(
    data: OTPRequest,
    request: Request,
    background: BackgroundTasks,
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
    request_limit = await _consume_request_limit(email)

    # User enumeration protection: the same 200, in the same time, whether the
    # email is unknown, has no usable profile, or is a real account. A down
    # Redis has already answered 503 at the rate limit above.
    background.add_task(_issue_code, email, db.get_bind())

    return {
        "success": True,
        "message": _REQUEST_OTP_MESSAGE,
        "email": email,
        "requests_remaining": request_limit.remaining,
        "request_warning": (
            request_limit.remaining <= settings.OTP_REQUEST_WARN_AT
        ),
    }


@router.post("/verify-otp")
async def verify_otp_route(
    data: OTPVerify,
    request: Request,
    background: BackgroundTasks,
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

    client_ip = request.client.host if request.client else "unknown"
    await _enforce_rate_limit(_VERIFY_OTP_IP_LIMITER, client_ip)
    await _enforce_rate_limit(
        _VERIFY_OTP_EMAIL_LIMITER, f"{email}|{client_ip}"
    )
    await _enforce_rate_limit(_VERIFY_OTP_EMAIL_TOTAL_LIMITER, email)

    # Lockout check runs before the account lookup so a locked email gets the
    # same 429 whether or not it exists.
    try:
        lock_ttl = await get_lock_ttl(email, client_ip)
    except RedisUnavailableError as e:
        raise HTTPException(
            status_code=503,
            detail=_AUTH_UNAVAILABLE,
        ) from e
    if lock_ttl:
        raise HTTPException(
            status_code=429,
            detail=_OTP_LOCKED_MESSAGE,
            headers={"Retry-After": str(lock_ttl)},
        )

    result = _otp_identity(email, db)

    if not result:
        # Uniform 400: unknown email and wrong OTP are indistinguishable.
        # Count the failure too so lockout behaviour does not reveal whether
        # the email exists.
        try:
            lock_ttl = await record_failed_attempt(email, client_ip)
        except RedisUnavailableError as e:
            raise HTTPException(
                status_code=503,
                detail=_AUTH_UNAVAILABLE,
            ) from e
        if lock_ttl:
            raise HTTPException(
                status_code=429,
                detail=_OTP_LOCKED_MESSAGE,
                headers={"Retry-After": str(lock_ttl)},
            )
        return await _invalid_otp_response(email, client_ip)

    role, profile_id = result

    try:
        is_valid = await verify_otp(
            email=email,
            role=role,
            otp=data.otp,
            client_ip=client_ip,
            background=background,
        )
    except OTPLockedError as e:
        # Returned, not raised: a raised error would drop the lockout notice.
        return JSONResponse(
            status_code=429,
            content={"detail": _OTP_LOCKED_MESSAGE},
            headers={"Retry-After": str(e.retry_after)},
        )
    except RedisUnavailableError as e:
        raise HTTPException(
            status_code=503,
            detail=_AUTH_UNAVAILABLE,
        ) from e

    if not is_valid:
        return await _invalid_otp_response(email, client_ip)

    user = (
        db.query(User)
        .filter(func.lower(User.email) == email, User.is_active == True)
        .first()
    )
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    # Told only after the code proved who is asking (R25).
    refuse_unapproved(db, email, role)
    # The code was checked for the primary role; the session starts in the
    # last-used role when the account holds several (R12).
    role, profile_id, roles = _login_identity(db, user, role, profile_id)

    # Server-side session (module 2b): user_sessions row + Redis idle key.
    # A 503 here (Redis down) means no cookie and no token are handed out.
    issued = await session_service.issue_session(
        db,
        user_id=user.user_id,
        profile_id=profile_id,
        email=email,
        role=role,
        login_method="otp",
        ip=client_ip,
        user_agent=request.headers.get("user-agent"),
    )

    # access_token stays in the body until the frontend moves to the cookie
    # (step 2g); it is the same session token, so revoke and idle apply.
    response = JSONResponse(
        {
            "message": "เข้าสู่ระบบสำเร็จ",
            "success": True,
            # TODO(before-production, R23 item 19): the cookies are the session; stop returning the token in the body.
            "access_token": issued.token,
            "token_type": "bearer",
            "role": role,
            "active_role": role,
            "roles": roles,
            "profile_id": profile_id,
            "email": email,
            "expires_at": issued.expires_at.isoformat(),
        }
    )
    session_service.set_session_cookies(response, issued)
    return response


@router.post("/logout")
async def logout(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """End the current session: revoke it and clear both cookies.

    A cookie session needs the CSRF header like any other write. A legacy
    token has no server-side session, so only the cookies are cleared.
    """
    jti = current_user.get("jti")
    if jti:
        await session_service.revoke_session(db, jti)
    response = JSONResponse({"success": True, "message": "ออกจากระบบแล้ว"})
    session_service.clear_session_cookies(response)
    return response


@router.get("/me")
async def get_current_user_info(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    ดึงข้อมูล current user จาก JWT token
    
    Returns:
        dict: ข้อมูล user พร้อม role, active_role, roles และ profile_id
    """
    user = _account_for(db, current_user)
    active = normalize_role(current_user.get("role")) or current_user.get("role")
    return {
        "message": "ได้ข้อมูลผู้ใช้แล้ว",
        "success": True,
        "user": {
            "email": current_user.get("email"),
            "role": current_user.get("role"),
            # R12/R23: every role the account holds, and the one in use now
            "active_role": active,
            "roles": role_service.roles_for_user(db, user),
            "profile_id": current_user.get("sub"),
            # RBAC: permissions granted to the authenticated (active) role
            "permissions": sorted(
                permissions_for_role(current_user.get("role"))
            ),
            # R3: the screens send a student who is not approved to the form.
            "eligibility_status": (
                student_eligibility(db, current_user.get("email")) if active == "student" else None
            ),
        }
    }


def _account_for(db: Session, current_user: dict) -> User:
    """The account of a verified token (the dependency already checked it)."""
    email = str(current_user.get("email") or "").strip().lower()
    user = db.query(User).filter(func.lower(User.email) == email).first()
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    return user


@router.post("/switch-role")
async def switch_role(
    data: SwitchRoleRequest,
    request: Request,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Continue as another role the account holds (R12, R23).

    Issues a new session for the new role that keeps the sign-in method and
    the original absolute limit (it does not add time), revokes the old one
    and writes an audit row. A cookie session needs the CSRF header.
    """
    user = _account_for(db, current_user)
    roles = role_service.roles_for_user(db, user)
    active = normalize_role(current_user.get("role"))
    target = data.role

    if target not in roles:
        raise HTTPException(status_code=403, detail="The account does not hold this role")
    if target == active:
        return {
            "success": True,
            "switched": False,
            "role": active,
            "active_role": active,
            "roles": roles,
            "profile_id": current_user.get("sub"),
        }

    jti = current_user.get("jti")
    old = (
        db.query(UserSession).filter(UserSession.token_id == jti).first()
        if jti
        else None
    )
    if old is None:
        raise HTTPException(
            status_code=409,
            detail="Sign in again to switch role",
        )
    profile_id = _profile_ref(db, user, target)
    if profile_id is None:
        raise HTTPException(
            status_code=409,
            detail="This account has no profile for that role yet",
        )

    expires_at = old.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    issued = await session_service.issue_session(
        db,
        user_id=user.user_id,
        profile_id=profile_id,
        email=user.email,
        role=target,
        login_method=old.login_method,
        ip=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
        expires_at=expires_at,
    )
    await session_service.revoke_session(db, jti)
    record_audit(
        db,
        current_user,
        request,
        "auth.switch_role",
        target_type="user",
        target_id=user.user_id,
        details={"from": active, "to": target},
    )

    response = JSONResponse(
        {
            "success": True,
            "switched": True,
            # TODO(before-production, R23 item 19): the cookies are the session; stop returning the token in the body.
            "access_token": issued.token,
            "token_type": "bearer",
            "role": target,
            "active_role": target,
            "roles": roles,
            "profile_id": profile_id,
            "email": user.email,
            "expires_at": issued.expires_at.isoformat(),
        }
    )
    session_service.set_session_cookies(response, issued)
    return response