"""Admin-managed system settings (stored and audited only; Batch B5).

The values in this table are deliberately not consumed by the OTP/auth
runtime. Applying an OTP TTL or maintenance enforcement requires a separate
reviewed change.
"""

from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.models.system_setting import SystemSetting
from app.models.user import User
from app.schemas.system_setting import (
    SystemSettingsResponse,
    SystemSettingsUpdate,
    SystemStatusResponse,
)


DEFAULT_MAINTENANCE_MODE = False
DEFAULT_OTP_TTL_SECONDS = settings.OTP_TTL_SECONDS
DEFAULT_MAX_UPLOAD_SIZE_MB = 10


def _actor_id(db: Session, current_user: dict | None) -> UUID | None:
    email = (current_user or {}).get("email")
    if not email:
        return None
    user = (
        db.query(User)
        .filter(func.lower(User.email) == str(email).lower())
        .first()
    )
    return user.user_id if user is not None else None


def _response(row: SystemSetting | None) -> SystemSettingsResponse:
    if row is None:
        return SystemSettingsResponse(
            maintenance_mode=DEFAULT_MAINTENANCE_MODE,
            otp_ttl_seconds=DEFAULT_OTP_TTL_SECONDS,
            max_upload_size_mb=DEFAULT_MAX_UPLOAD_SIZE_MB,
            updated_by=None,
            updated_at=None,
        )
    return SystemSettingsResponse.model_validate(row)


def get_settings(db: Session) -> SystemSettingsResponse:
    return _response(db.get(SystemSetting, 1))


def get_public_status(db: Session) -> SystemStatusResponse:
    row = db.get(SystemSetting, 1)
    return SystemStatusResponse(
        maintenance_mode=(
            bool(row.maintenance_mode)
            if row is not None
            else DEFAULT_MAINTENANCE_MODE
        )
    )


def update_settings(
    db: Session,
    current_user: dict | None,
    data: SystemSettingsUpdate,
) -> tuple[SystemSettingsResponse, dict]:
    row = db.get(SystemSetting, 1)
    payload = data.model_dump(exclude_unset=True)

    # The sign-in screen shows the stored OTP values while the OTP runtime
    # still uses its own constants, so a change here would make the screen lie.
    current_ttl = (
        DEFAULT_OTP_TTL_SECONDS if row is None else row.otp_ttl_seconds
    )
    if payload.get("otp_ttl_seconds", current_ttl) != current_ttl:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="OTP settings are fixed for now",
        )

    created = row is None
    if row is None:
        row = SystemSetting(id=1)
        db.add(row)
        db.flush()

    changed: dict[str, dict] = {}
    for field, value in payload.items():
        old = getattr(row, field)
        if old != value:
            changed[field] = {"from": old, "to": value}
            setattr(row, field, value)

    if changed or created:
        row.updated_by = _actor_id(db, current_user)
        row.updated_at = datetime.now(timezone.utc)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid system settings",
        ) from None
    db.refresh(row)
    return _response(row), changed
