from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.core.dependencies import require_permission
from app.core.rbac import (
    PERM_ADMIN_ANNOUNCEMENTS_MANAGE,
    PERM_STUDENT_ANNOUNCEMENTS_READ,
)
from app.database import get_db
from app.schemas.announcement import (
    AnnouncementCreate,
    AnnouncementListResponse,
    AnnouncementResponse,
    AnnouncementUpdate,
)
from app.services import announcement_service
from app.services.audit_service import record_audit


router = APIRouter(tags=["Announcements"])


@router.get(
    "/admin/announcements",
    response_model=AnnouncementListResponse,
)
def list_announcements(
    target: Literal["all", "student", "advisor", "mentor", "staff"] | None = (
        Query(default=None)
    ),
    priority: Literal["normal", "important", "critical"] | None = Query(
        default=None
    ),
    is_active: bool | None = Query(default=None),
    search: str | None = Query(default=None, max_length=255),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    current_user=Depends(require_permission(PERM_ADMIN_ANNOUNCEMENTS_MANAGE)),
    db: Session = Depends(get_db),
):
    """Admin list of all announcements, including inactive ones."""
    return announcement_service.list_admin(
        db, target, priority, is_active, search, page, page_size
    )


@router.get(
    "/admin/announcements/{announcement_id}",
    response_model=AnnouncementResponse,
)
def get_announcement(
    announcement_id: UUID,
    current_user=Depends(require_permission(PERM_ADMIN_ANNOUNCEMENTS_MANAGE)),
    db: Session = Depends(get_db),
):
    return announcement_service.get_one(db, announcement_id)


@router.post(
    "/admin/announcements",
    response_model=AnnouncementResponse,
    status_code=201,
)
def create_announcement(
    data: AnnouncementCreate,
    request: Request,
    current_user=Depends(require_permission(PERM_ADMIN_ANNOUNCEMENTS_MANAGE)),
    db: Session = Depends(get_db),
):
    result = announcement_service.create(db, current_user, data)
    record_audit(
        db,
        current_user,
        request,
        "announcement.create",
        target_type="announcement",
        target_id=result.announcement_id,
        details={
            "target": result.target,
            "priority": result.priority,
            "is_active": result.is_active,
        },
    )
    return result


@router.patch(
    "/admin/announcements/{announcement_id}",
    response_model=AnnouncementResponse,
)
def update_announcement(
    announcement_id: UUID,
    data: AnnouncementUpdate,
    request: Request,
    current_user=Depends(require_permission(PERM_ADMIN_ANNOUNCEMENTS_MANAGE)),
    db: Session = Depends(get_db),
):
    result, changed = announcement_service.update(db, announcement_id, data)
    record_audit(
        db,
        current_user,
        request,
        "announcement.update",
        target_type="announcement",
        target_id=result.announcement_id,
        details={"changed_fields": sorted(changed)},
    )
    return result


@router.delete("/admin/announcements/{announcement_id}")
def delete_announcement(
    announcement_id: UUID,
    request: Request,
    current_user=Depends(require_permission(PERM_ADMIN_ANNOUNCEMENTS_MANAGE)),
    db: Session = Depends(get_db),
):
    result = announcement_service.delete(db, announcement_id)
    record_audit(
        db,
        current_user,
        request,
        "announcement.delete",
        target_type="announcement",
        target_id=announcement_id,
        details={"target": result["target"]},
    )
    return result


@router.get(
    "/students/me/announcements",
    response_model=AnnouncementListResponse,
)
def get_my_announcements(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    current_user=Depends(require_permission(PERM_STUDENT_ANNOUNCEMENTS_READ)),
    db: Session = Depends(get_db),
):
    """Active, student-visible broadcasts; no other role can call this."""
    return announcement_service.list_for_student(db, page, page_size)
