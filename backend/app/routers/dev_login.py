"""Dev login: pick any seeded account and sign in as it (CLAUDE.md R11).

Exists because SSO Development Mode works for one test username only. Every
route answers 404 unless ``DEV_LOGIN_ENABLED`` is true **and** ``APP_ENV`` is
``local``; the settings also refuse to load with the flag on elsewhere, so
this is a second lock, not the only one. Sessions are recorded with
``login_method = 'dev'``.
"""

from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import settings
from app.core.eligibility import refuse_if_waiting
from app.core.rbac import normalize_role
from app.database import get_db
from app.models.user import User
from app.routers.auth import _login_identity, _profile_ref
from app.services import role_service, session_service


def _require_dev_login() -> None:
    if not (settings.DEV_LOGIN_ENABLED and settings.APP_ENV == "local"):
        raise HTTPException(status_code=404, detail="Not Found")


router = APIRouter(
    prefix="/auth/dev",
    tags=["Dev login (local only)"],
    dependencies=[Depends(_require_dev_login)],
)


class DevLoginRequest(BaseModel):
    email: str = Field(..., max_length=254)
    role: Optional[Literal["student", "advisor", "mentor", "staff", "admin"]] = None


@router.get("/users")
def list_dev_users(db: Session = Depends(get_db)):
    users = (
        db.query(User)
        .filter(User.is_active == True)  # noqa: E712
        .order_by(User.email)
        .limit(200)
        .all()
    )
    return {
        "users": [
            {"email": u.email, "roles": role_service.roles_for_user(db, u)}
            for u in users
        ]
    }


@router.post("/login")
async def dev_login(
    data: DevLoginRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    email = data.email.strip().lower()
    user = (
        db.query(User)
        .filter(func.lower(User.email) == email, User.is_active == True)  # noqa: E712
        .first()
    )
    if user is None:
        raise HTTPException(status_code=404, detail="No active account with this e-mail")

    roles = role_service.roles_for_user(db, user)
    if data.role is not None:
        if data.role not in roles:
            raise HTTPException(status_code=403, detail="The account does not hold this role")
        role = data.role
        profile_id = _profile_ref(db, user, role)
    else:
        primary = normalize_role(user.role) or (roles[0] if roles else None)
        profile_id = _profile_ref(db, user, primary) if primary else None
        role = primary
        if profile_id is not None:
            role, profile_id, roles = _login_identity(db, user, primary, profile_id)
        else:
            for candidate in roles:
                profile_id = _profile_ref(db, user, candidate)
                if profile_id is not None:
                    role = candidate
                    break
    if role is None or profile_id is None:
        raise HTTPException(status_code=409, detail="This account has no profile for any role yet")
    refuse_if_waiting(db, user.email, role)

    issued = await session_service.issue_session(
        db,
        user_id=user.user_id,
        profile_id=profile_id,
        email=user.email,
        role=role,
        login_method="dev",
        ip=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
    )
    response = JSONResponse(
        {
            "message": "เข้าสู่ระบบ (dev) สำเร็จ",
            "success": True,
            # TODO(before-production, R23 item 19): the cookies are the session; stop returning the token in the body.
            "access_token": issued.token,
            "token_type": "bearer",
            "role": role,
            "active_role": role,
            "roles": roles,
            "profile_id": profile_id,
            "email": user.email,
            "expires_at": issued.expires_at.isoformat(),
        }
    )
    session_service.set_session_cookies(response, issued)
    return response
