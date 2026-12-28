from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.orm import Session

from app.core.dependencies import require_role
from app.database import get_db
from app.schemas.advisor_assignment import (
    ActiveAdvisorResponse,
    AdvisorAssignmentCreate,
    AdvisorAssignmentResponse,
    AdvisorBulkAssign,
    AdvisorChange,
    AdvisorQuota,
    AdvisorStudentResponse,
    EligibleStudentResponse,
    StudentAdvisorResponse,
)
from app.services import advisor_assignment_service
from app.services.audit_service import record_audit


router = APIRouter(tags=["Advisor Assignments"])


@router.get(
    "/staffs/advisor-assignments/eligible-students",
    response_model=list[EligibleStudentResponse],
)
def get_eligible_students(
    include_assigned: bool = Query(default=False),
    current_user: dict = Depends(require_role("staff")),
    db: Session = Depends(get_db),
):
    return advisor_assignment_service.list_eligible_students(
        db, current_user, include_assigned=include_assigned
    )


@router.get(
    "/staffs/advisor-assignments/active-advisors",
    response_model=list[ActiveAdvisorResponse],
)
def get_active_advisors(
    current_user: dict = Depends(require_role("staff")),
    db: Session = Depends(get_db),
):
    return advisor_assignment_service.list_active_advisors(db, current_user)


@router.get(
    "/staffs/advisor-assignments",
    response_model=list[AdvisorAssignmentResponse],
)
def get_assignments(
    current_user: dict = Depends(require_role("staff")),
    db: Session = Depends(get_db),
):
    return advisor_assignment_service.list_assignments(db, current_user)


def _audit_assigned(db, current_user, request, result: AdvisorAssignmentResponse) -> None:
    details = {"student_id": result.student_id, "advisor_id": str(result.advisor_id)}
    if result.over_quota:
        details["over_quota"] = True
    record_audit(
        db,
        current_user,
        request,
        "assignment.create",
        target_type="advisor_student_assignment",
        target_id=result.assignment_id,
        details=details,
    )


@router.post(
    "/staffs/advisor-assignments",
    response_model=AdvisorAssignmentResponse,
    status_code=status.HTTP_201_CREATED,
)
def assign_advisor(
    payload: AdvisorAssignmentCreate,
    http_request: Request,
    current_user: dict = Depends(require_role("staff")),
    db: Session = Depends(get_db),
):
    result = advisor_assignment_service.create_assignment(
        db, current_user, payload.student_id, payload.advisor_id, payload.over_quota_confirmed
    )
    _audit_assigned(db, current_user, http_request, result)
    return result


@router.post(
    "/staffs/advisor-assignments/bulk",
    response_model=list[AdvisorAssignmentResponse],
    status_code=status.HTTP_201_CREATED,
)
def assign_advisor_to_many(
    payload: AdvisorBulkAssign,
    http_request: Request,
    current_user: dict = Depends(require_role("staff")),
    db: Session = Depends(get_db),
):
    results = advisor_assignment_service.assign_advisor(
        db, current_user, payload.student_ids, payload.advisor_id, payload.over_quota_confirmed
    )
    for result in results:
        _audit_assigned(db, current_user, http_request, result)
    return results


@router.post(
    "/staffs/advisor-assignments/{assignment_id}/change",
    response_model=AdvisorAssignmentResponse,
)
def change_advisor(
    assignment_id: UUID,
    payload: AdvisorChange,
    http_request: Request,
    current_user: dict = Depends(require_role("staff")),
    db: Session = Depends(get_db),
):
    result = advisor_assignment_service.change_advisor(
        db, current_user, assignment_id, payload.advisor_id, payload.reason, payload.over_quota_confirmed
    )
    details = {
        "student_id": result.student_id,
        "old_assignment_id": str(assignment_id),
        "advisor_id": str(result.advisor_id),
        "reason": payload.reason,
    }
    if result.over_quota:
        details["over_quota"] = True
    record_audit(
        db,
        current_user,
        http_request,
        "assignment.change",
        target_type="advisor_student_assignment",
        target_id=result.assignment_id,
        details=details,
    )
    return result


@router.get("/staffs/advisor-assignments/settings", response_model=AdvisorQuota)
def read_advisor_settings(
    current_user: dict = Depends(require_role("staff")),
    db: Session = Depends(get_db),
):
    return advisor_assignment_service.get_advisor_quota(db)


@router.put("/staffs/advisor-assignments/settings", response_model=AdvisorQuota)
def write_advisor_settings(
    payload: AdvisorQuota,
    http_request: Request,
    current_user: dict = Depends(require_role("staff")),
    db: Session = Depends(get_db),
):
    old = advisor_assignment_service.set_advisor_quota(db, current_user, payload)
    record_audit(
        db,
        current_user,
        http_request,
        "cwie_settings.advisor_student_quota",
        target_type="cwie_settings",
        details={"old": old, "new": payload.advisor_student_quota},
    )
    return payload


@router.get(
    "/advisors/me/students",
    response_model=list[AdvisorStudentResponse],
)
def get_my_students(
    current_user: dict = Depends(require_role("advisor")),
    db: Session = Depends(get_db),
):
    return advisor_assignment_service.list_my_advisor_students(db, current_user)


@router.get(
    "/students/me/advisor",
    response_model=StudentAdvisorResponse,
)
def get_current_student_advisor(
    current_user: dict = Depends(require_role("student")),
    db: Session = Depends(get_db),
):
    return advisor_assignment_service.get_my_advisor(db, current_user)
