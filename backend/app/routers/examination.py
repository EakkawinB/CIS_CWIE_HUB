from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.core.dependencies import require_permission
from app.core.rbac import (
    PERM_STAFF_COOP_VISITS_MANAGE,
    PERM_STAFF_EXAMINATIONS_MANAGE,
    PERM_STUDENT_EXAMINATIONS_READ,
)
from app.database import get_db
from app.schemas.examination import (
    ExaminationCreate,
    ExaminationResponse,
    ExaminationUpdate,
    StaffRecordsResponse,
)
from app.services import examination_service
from app.services.audit_service import record_audit


router = APIRouter(tags=["Examinations"])


@router.get(
    "/staffs/examinations",
    response_model=list[ExaminationResponse],
)
def get_staff_examinations(
    internship_id: UUID | None = Query(default=None),
    student_id: int | None = Query(default=None),
    status_filter: Literal["scheduled", "completed", "cancelled"] | None = Query(
        default=None, alias="status"
    ),
    from_date: datetime | None = Query(default=None),
    to_date: datetime | None = Query(default=None),
    current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
    db: Session = Depends(get_db),
):
    """List examinations; filter with `status`, dates, student, internship."""
    return examination_service.list_staff_examinations(
        db,
        current_user,
        internship_id,
        student_id,
        status_filter,
        from_date,
        to_date,
    )


@router.post(
    "/staffs/examinations",
    response_model=ExaminationResponse,
    status_code=201,
)
def schedule_examination(
    data: ExaminationCreate,
    http_request: Request,
    current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
    db: Session = Depends(get_db),
):
    result = examination_service.create_examination(
        db, current_user, data
    )
    record_audit(
        db,
        current_user,
        http_request,
        "examination.schedule",
        target_type="examination",
        target_id=result.examination_id,
        details={
            "internship_id": str(result.internship_id),
            "student_id": result.student_id,
            "exam_date": str(result.exam_date),
            "status": result.status,
        },
    )
    return result


@router.patch(
    "/staffs/examinations/{examination_id}",
    response_model=ExaminationResponse,
)
def update_staff_examination(
    examination_id: UUID,
    data: ExaminationUpdate,
    http_request: Request,
    current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
    db: Session = Depends(get_db),
):
    result = examination_service.update_examination(
        db, current_user, examination_id, data
    )
    record_audit(
        db,
        current_user,
        http_request,
        "examination.update",
        target_type="examination",
        target_id=result.examination_id,
        details={
            "internship_id": str(result.internship_id),
            "student_id": result.student_id,
            "status": result.status,
            "result": result.result,
            "grade": result.grade,
        },
    )
    return result


@router.get(
    "/students/me/examinations",
    response_model=list[ExaminationResponse],
)
def get_my_examinations(
    current_user=Depends(require_permission(PERM_STUDENT_EXAMINATIONS_READ)),
    db: Session = Depends(get_db),
):
    """Read-only own examination schedule/results."""
    return examination_service.list_student_examinations(db, current_user)


@router.get(
    "/staffs/internships/{internship_id}/visits-examinations",
    response_model=StaffRecordsResponse,
)
def get_staff_records(
    internship_id: UUID,
    current_user=Depends(require_permission(PERM_STAFF_COOP_VISITS_MANAGE)),
    db: Session = Depends(get_db),
):
    """Combined visits and examinations for one internship."""
    return examination_service.get_staff_records(
        db, current_user, internship_id
    )
