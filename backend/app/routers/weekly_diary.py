from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.core.dependencies import require_permission
from app.core.rbac import (
    PERM_ADVISOR_DIARIES_READ,
    PERM_ADVISOR_DIARIES_REVIEW,
    PERM_STUDENT_DIARIES_READ,
    PERM_STUDENT_DIARIES_SUBMIT,
)
from app.database import get_db
from app.schemas.weekly_diary import (
    WeeklyDiaryCreate,
    WeeklyDiaryResponse,
    WeeklyDiaryReview,
)
from app.services import weekly_diary_service
from app.services.audit_service import record_audit


router = APIRouter(tags=["Weekly Diaries"])


@router.get(
    "/students/me/diaries",
    response_model=list[WeeklyDiaryResponse],
)
def get_my_diaries(
    current_user=Depends(require_permission(PERM_STUDENT_DIARIES_READ)),
    db: Session = Depends(get_db),
):
    """Return the authenticated student's own diaries."""
    return weekly_diary_service.list_student_diaries(db, current_user)


@router.post(
    "/students/me/diaries",
    response_model=WeeklyDiaryResponse,
    status_code=201,
)
def submit_diary(
    data: WeeklyDiaryCreate,
    http_request: Request,
    current_user=Depends(require_permission(PERM_STUDENT_DIARIES_SUBMIT)),
    db: Session = Depends(get_db),
):
    """Submit a weekly diary for the student's placed internship."""
    result = weekly_diary_service.create_student_diary(
        db, current_user, data
    )
    record_audit(
        db,
        current_user,
        http_request,
        "diary.submit",
        target_type="weekly_diary",
        target_id=result.diary_id,
        details={
            "internship_id": str(result.internship_id),
            "week_start_date": str(result.week_start_date),
            "status": result.status,
        },
    )
    return result


@router.get(
    "/advisors/me/diaries",
    response_model=list[WeeklyDiaryResponse],
)
def get_advisor_diaries(
    status_filter: Literal["pending", "approved", "rejected"] | None = Query(
        default=None, alias="status"
    ),
    current_user=Depends(require_permission(PERM_ADVISOR_DIARIES_READ)),
    db: Session = Depends(get_db),
):
    """List assigned placed students' diaries; filter with `status`."""
    return weekly_diary_service.list_advisor_diaries(
        db, current_user, status_filter
    )


@router.patch(
    "/advisors/me/diaries/{diary_id}",
    response_model=WeeklyDiaryResponse,
)
def review_diary(
    diary_id: UUID,
    data: WeeklyDiaryReview,
    http_request: Request,
    current_user=Depends(require_permission(PERM_ADVISOR_DIARIES_REVIEW)),
    db: Session = Depends(get_db),
):
    """Approve/reject a pending diary of an assigned, placed student."""
    result = weekly_diary_service.review_diary(
        db, current_user, diary_id, data
    )
    record_audit(
        db,
        current_user,
        http_request,
        "diary.review",
        target_type="weekly_diary",
        target_id=result.diary_id,
        details={
            "student_id": result.student_id,
            "status": result.status,
        },
    )
    return result
