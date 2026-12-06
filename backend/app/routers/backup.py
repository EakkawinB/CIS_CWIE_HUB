from typing import Literal
from uuid import UUID

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    Query,
    Request,
    status,
)
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.dependencies import require_permission
from app.core.rbac import PERM_ADMIN_BACKUPS_MANAGE
from app.database import get_db
from app.schemas.backup import BackupListResponse, BackupSnapshotResponse
from app.services import backup_service
from app.services.audit_service import record_audit


router = APIRouter(tags=["Backups"])


@router.post(
    "/admin/backups",
    response_model=BackupSnapshotResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
def create_backup(
    request: Request,
    background_tasks: BackgroundTasks,
    current_user=Depends(require_permission(PERM_ADMIN_BACKUPS_MANAGE)),
    db: Session = Depends(get_db),
):
    """Queue a logical database backup; the JSON response is the pending row."""
    result = backup_service.create_snapshot(db, current_user)
    record_audit(
        db,
        current_user,
        request,
        "admin.backup.create",
        target_type="backup_snapshot",
        target_id=result.backup_id,
        details={"status": result.status, "prefix": result.prefix},
    )
    background_tasks.add_task(
        backup_service.run_backup_job, result.backup_id
    )
    return result


@router.get(
    "/admin/backups",
    response_model=BackupListResponse,
)
def list_backups(
    status_filter: Literal[
        "pending", "running", "completed", "failed"
    ]
    | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    current_user=Depends(require_permission(PERM_ADMIN_BACKUPS_MANAGE)),
    db: Session = Depends(get_db),
):
    return backup_service.list_snapshots(
        db, status_filter, page, page_size
    )


@router.get("/admin/backups/{backup_id}/download")
def download_backup(
    backup_id: UUID,
    request: Request,
    artifact: Literal["schema", "data", "manifest"] = Query(
        default="manifest"
    ),
    current_user=Depends(require_permission(PERM_ADMIN_BACKUPS_MANAGE)),
    db: Session = Depends(get_db),
):
    path, media_type = backup_service.download_path(
        db, backup_id, artifact
    )
    record_audit(
        db,
        current_user,
        request,
        "admin.backup.download",
        target_type="backup_snapshot",
        target_id=backup_id,
        details={"artifact": artifact},
    )
    return FileResponse(
        path,
        media_type=media_type,
        filename=path.name,
    )
