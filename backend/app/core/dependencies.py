import hmac

from fastapi import Depends, HTTPException, Request, status, Security
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials, HTTPBasic, HTTPBasicCredentials
from typing import Dict, Any, Optional, Callable

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import settings
from app.core import eligibility
from app.core.rbac import normalize_role, role_has_permission
from app.core.security import verify_token
from app.database import get_db
from app.models.user import User
from app.models.user_session import UserSession
from app.services import role_service, session_service

# Make security optional - don't require auth header
security = HTTPBearer(auto_error=False)


def _require_active_account(db: Session, payload: Dict[str, Any]) -> None:
    """Reject tokens whose account is missing or suspended (checked in DB).

    A session belongs to the account it was issued to: it is found through
    the session row, and ends if that account no longer has the token's
    address. Only a legacy token, with no session, is matched by address.
    """
    email = str(payload.get("email") or "").strip().lower()
    query = db.query(User).filter(func.lower(User.email) == email)
    jti = payload.get("jti")
    if jti:
        query = query.join(UserSession, UserSession.user_id == User.user_id).filter(
            UserSession.token_id == jti
        )
    user = query.first() if email else None
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    # The role in the token must still be one the account holds, so removing
    # a role (Admin) takes effect on live sessions at once.
    active = normalize_role(payload.get("role"))
    if active is None or active not in role_service.roles_for_user(db, user):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )


_SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def _forbidden_csrf() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="CSRF token missing or invalid",
    )


async def _verified_payload(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security),
) -> Dict[str, Any]:
    """Token from the Authorization header or the session cookie, verified.

    Checks the signature and absolute expiry, then the server-side session
    (revoked / idle, Redis). A cookie session also needs the CSRF header on
    unsafe methods; a Bearer token does not, because browsers never attach
    it on their own.
    """
    via = None
    token = None
    if credentials:
        token, via = credentials.credentials, "bearer"
    else:
        cookie = request.cookies.get(settings.SESSION_COOKIE_NAME)
        if cookie:
            token, via = cookie, "cookie"
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization header required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = verify_token(token)
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    await session_service.check_session(payload)

    if via == "cookie":
        jti = payload.get("jti")
        if not jti:
            # Only session tokens ride in the cookie; a legacy token there
            # would skip the CSRF check below.
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired token",
                headers={"WWW-Authenticate": "Bearer"},
            )
        if request.method not in _SAFE_METHODS:
            supplied = request.headers.get("X-CSRF-Token", "")
            if not hmac.compare_digest(
                supplied, session_service.csrf_token_for(jti)
            ):
                raise _forbidden_csrf()

    return payload


def _require_approved_student(db: Session, payload: Dict[str, Any], route: str) -> None:
    """R3: until approved, a student reaches registration and profile only."""
    if normalize_role(payload.get("role")) != "student" or route in eligibility.OPEN_ROUTES:
        return
    if eligibility.student_eligibility(db, payload.get("email")) != "approved":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=eligibility.NOT_APPROVED_DETAIL,
        )


def get_current_user(
    request: Request,
    payload: Dict[str, Any] = Depends(_verified_payload),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """
    ดึงข้อมูล current user จาก session (cookie หรือ Bearer token) (required)

    ตรวจลายเซ็น, session ฝั่ง server (ถูกเพิกถอน/ไม่ได้ใช้งานนานเกินกำหนด)
    แล้วตรวจใน DB ทุก request ว่าบัญชียังมีอยู่และ is_active
    (บัญชีที่ถูกระงับต้องใช้ token เดิมไม่ได้ทันที)

    Returns:
        Dict: Token payload ที่มี sub, email, role, jti, exp

    Raises:
        HTTPException: 401 ถ้าไม่มี/ไม่ถูกต้อง, 403 ถ้า CSRF ไม่ผ่าน,
        503 ถ้า Redis ใช้ไม่ได้
    """
    _require_active_account(db, payload)
    _require_approved_student(db, payload, getattr(request.scope.get("route"), "path", ""))
    return payload


def get_current_user_optional(
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security),
) -> Optional[Dict[str, Any]]:
    """
    ดึงข้อมูล current user จาก JWT token (optional)
    
    Returns:
        Dict: Token payload หรือ None ถ้าไม่มี token
    """
    if credentials is None:
        return None
    
    token = credentials.credentials
    return verify_token(token)


def require_role(*required_roles: str) -> Callable[[Dict[str, Any]], Dict[str, Any]]:
    """
    Dependency factory that checks the JWT role independently of the client.

    The role comes from the signed token (never from request parameters) and
    is normalized first, so legacy values (``teacher`` / ``adviser``) and
    dirty values stored in the database (e.g. ``"student\\n"``) still map to
    the correct role. Unknown roles are always denied.
    """
    allowed = set()
    for role in required_roles:
        canonical_role = normalize_role(role)
        allowed.add(
            canonical_role if canonical_role is not None else str(role).strip().lower()
        )

    async def check_role(
        current_user: Dict[str, Any] = Depends(get_current_user)
    ) -> Dict[str, Any]:
        user_role = current_user.get("role")
        if normalize_role(user_role) in allowed:
            return current_user
        required = ", ".join(sorted(allowed))
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"This endpoint requires '{required}' role. "
                f"You have '{user_role}' role."
            ),
        )

    return check_role


def require_permission(permission: str) -> Callable[[Dict[str, Any]], Dict[str, Any]]:
    """Dependency factory that checks a permission from the signed JWT role.

    Use this instead of ``require_role`` when more than one role may perform
    the action. The role is still read from the token and normalized; the
    permission catalogue in ``app.core.rbac`` is the only source of truth.
    """

    async def check_permission(
        current_user: Dict[str, Any] = Depends(get_current_user)
    ) -> Dict[str, Any]:
        user_role = current_user.get("role")
        if role_has_permission(user_role, permission):
            return current_user
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"This endpoint requires the '{permission}' permission. "
                f"You have '{user_role}' role."
            ),
        )

    return check_permission
