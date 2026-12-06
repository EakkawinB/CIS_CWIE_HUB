from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.student import StudentProfileResponse
from app.schemas.timesheet import TimesheetCreate, TimesheetResponse
from app.core.dependencies import require_permission, require_role
from app.core.identity import get_student_for_user
from app.core.rbac import (
    PERM_STUDENT_TIMESHEETS_READ,
    PERM_STUDENT_TIMESHEETS_SUBMIT,
)
from app.services import mentor_service


router = APIRouter(
    prefix="/students",
    tags=["Students"]
)


@router.get(
    "/me",
    response_model=StudentProfileResponse
)
def get_my_profile(
    current_user=Depends(require_role("student")),
    db: Session = Depends(get_db)
):
    student = get_student_for_user(db, current_user)

    if not student:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="ไม่พบข้อมูลนักศึกษา"
        )

    return student


@router.get(
    "/me/timesheets",
    response_model=list[TimesheetResponse],
)
def get_my_timesheets(
    current_user=Depends(require_permission(PERM_STUDENT_TIMESHEETS_READ)),
    db: Session = Depends(get_db),
):
    return mentor_service.list_student_timesheets(db, current_user)


@router.post(
    "/me/timesheets",
    response_model=TimesheetResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_timesheet(
    data: TimesheetCreate,
    current_user=Depends(require_permission(PERM_STUDENT_TIMESHEETS_SUBMIT)),
    db: Session = Depends(get_db),
):
    return mentor_service.create_student_timesheet(db, current_user, data)
