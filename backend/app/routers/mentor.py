from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.mentor import MentorProfileResponse, MentorStudentResponse
from app.schemas.timesheet import TimesheetResponse, TimesheetReview
from app.schemas.evaluation import EvaluationCreate, EvaluationResponse
from app.core.dependencies import require_permission, require_role
from app.core.identity import get_mentor_for_user
from app.core.rbac import (
    PERM_MENTOR_EVALUATION_READ,
    PERM_MENTOR_EVALUATION_SUBMIT,
    PERM_MENTOR_STUDENTS_READ,
    PERM_MENTOR_TIMESHEETS_READ,
    PERM_MENTOR_TIMESHEETS_REVIEW,
)
from app.services import mentor_service
from app.services.audit_service import record_audit


router = APIRouter(
    prefix="/mentors",
    tags=["Mentors"]
)


@router.get(
    "/me",
    response_model=MentorProfileResponse
)
def get_my_profile(
    current_user=Depends(require_role("mentor")),
    db: Session = Depends(get_db)
):
    mentor = get_mentor_for_user(db, current_user)

    if not mentor:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="ไม่พบข้อมูลพี่เลี้ยง"
        )

    return mentor


@router.get(
    "/me/students",
    response_model=list[MentorStudentResponse],
)
def get_my_students(
    current_user=Depends(require_permission(PERM_MENTOR_STUDENTS_READ)),
    db: Session = Depends(get_db),
):
    return mentor_service.list_mentor_students(db, current_user)


@router.get(
    "/me/timesheets",
    response_model=list[TimesheetResponse],
)
def get_my_timesheets(
    status_filter: Literal["pending", "approved", "rejected"] | None = Query(
        default=None, alias="status"
    ),
    current_user=Depends(require_permission(PERM_MENTOR_TIMESHEETS_READ)),
    db: Session = Depends(get_db),
):
    return mentor_service.list_mentor_timesheets(
        db, current_user, status_filter
    )


@router.patch(
    "/me/timesheets/{timesheet_id}",
    response_model=TimesheetResponse,
)
def review_timesheet(
    timesheet_id: UUID,
    data: TimesheetReview,
    http_request: Request,
    current_user=Depends(require_permission(PERM_MENTOR_TIMESHEETS_REVIEW)),
    db: Session = Depends(get_db),
):
    result = mentor_service.review_timesheet(
        db, current_user, timesheet_id, data
    )
    record_audit(
        db,
        current_user,
        http_request,
        "timesheet.review",
        target_type="timesheet",
        target_id=result.timesheet_id,
        details={
            "status": result.status,
            "student_id": result.student_id,
        },
    )
    return result


@router.get(
    "/me/evaluations",
    response_model=list[EvaluationResponse],
)
def get_my_evaluations(
    current_user=Depends(require_permission(PERM_MENTOR_EVALUATION_READ)),
    db: Session = Depends(get_db),
):
    return mentor_service.list_mentor_evaluations(db, current_user)


@router.post(
    "/me/evaluations",
    response_model=EvaluationResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_evaluation(
    data: EvaluationCreate,
    http_request: Request,
    current_user=Depends(require_permission(PERM_MENTOR_EVALUATION_SUBMIT)),
    db: Session = Depends(get_db),
):
    result = mentor_service.create_evaluation(db, current_user, data)
    record_audit(
        db,
        current_user,
        http_request,
        "evaluation.submit",
        target_type="evaluation",
        target_id=result.evaluation_id,
        details={
            "student_id": result.student_id,
            "period": result.period,
            "total_score": result.total_score,
        },
    )
    return result