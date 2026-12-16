"""The signed-in person's own profile (phone only for now) and the phone
numbers other people may see (CLAUDE.md R22 point 12, R23 point 5).
"""

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, ConfigDict, field_validator
from sqlalchemy.orm import Session

from app.core.dependencies import require_role
from app.core.rbac import ALL_ROLES, ROLE_STAFF, normalize_role
from app.database import get_db
from app.models.user import User
from app.routers.auth import _account_for
from app.services import phone_service, role_service
from app.services.audit_service import record_audit

router = APIRouter(tags=["Profile"])


class ProfilePhoneUpdate(BaseModel):
    """Only the phone can be changed here; any other field is refused."""

    model_config = ConfigDict(extra="forbid")

    phone: Optional[str] = None

    @field_validator("phone")
    @classmethod
    def _check_phone(cls, value: Optional[str]) -> Optional[str]:
        return phone_service.normalize_phone(value)


def _profile(db: Session, user: User, current_user: dict) -> dict:
    return {
        "user_id": str(user.user_id),
        "email": user.email,
        "phone": user.phone,
        "roles": role_service.roles_for_user(db, user),
        "active_role": normalize_role(current_user.get("role")),
    }


@router.get("/me/profile")
def get_my_profile(
    current_user=Depends(require_role(*ALL_ROLES)),
    db: Session = Depends(get_db),
):
    return _profile(db, _account_for(db, current_user), current_user)


@router.patch("/me/profile")
def update_my_profile(
    data: ProfilePhoneUpdate,
    request: Request,
    current_user=Depends(require_role(*ALL_ROLES)),
    db: Session = Depends(get_db),
):
    user = _account_for(db, current_user)
    user.phone = data.phone
    db.commit()
    # The number itself is personal data and never goes into the audit log.
    record_audit(
        db,
        current_user,
        request,
        "profile.phone_update",
        target_type="user",
        target_id=user.user_id,
        details={"cleared": data.phone is None},
    )
    return _profile(db, user, current_user)


@router.get("/users/{user_id}/phone")
def get_phone(
    user_id: UUID,
    current_user=Depends(require_role(*ALL_ROLES)),
    db: Session = Depends(get_db),
):
    """Another person's number, only if the viewer's active role may see it.

    Everyone but staff gets the same 403 for an unknown account as for a
    forbidden one, so the endpoint does not reveal which accounts exist.
    """
    viewer = _account_for(db, current_user)
    active = normalize_role(current_user.get("role"))
    target = db.query(User).filter(User.user_id == user_id).first()
    if target is None:
        if active == ROLE_STAFF:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed")
    if not phone_service.can_view_phone(db, viewer, active, target):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed")
    return {"user_id": str(target.user_id), "phone": target.phone}
