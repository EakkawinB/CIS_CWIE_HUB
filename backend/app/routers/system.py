from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.core.dependencies import require_permission
from app.core.rbac import PERM_ADMIN_CONFIG_MANAGE
from app.database import get_db
from app.schemas.system_setting import (
    SystemSettingsResponse,
    SystemSettingsUpdate,
    SystemStatusResponse,
)
from app.services import system_setting_service
from app.services.audit_service import record_audit


router = APIRouter(tags=["System"])


@router.get(
    "/system/status",
    response_model=SystemStatusResponse,
)
def get_system_status(db: Session = Depends(get_db)):
    """Public status: only the maintenance flag is exposed."""
    return system_setting_service.get_public_status(db)


@router.get(
    "/admin/settings",
    response_model=SystemSettingsResponse,
)
def get_settings(
    current_user=Depends(require_permission(PERM_ADMIN_CONFIG_MANAGE)),
    db: Session = Depends(get_db),
):
    return system_setting_service.get_settings(db)


@router.patch(
    "/admin/settings",
    response_model=SystemSettingsResponse,
)
def update_settings(
    data: SystemSettingsUpdate,
    request: Request,
    current_user=Depends(require_permission(PERM_ADMIN_CONFIG_MANAGE)),
    db: Session = Depends(get_db),
):
    result, changed = system_setting_service.update_settings(
        db, current_user, data
    )
    record_audit(
        db,
        current_user,
        request,
        "admin.settings.update",
        target_type="system_settings",
        target_id="1",
        details={
            "changed_fields": sorted(changed),
            "changes": changed,
        },
    )
    return result
