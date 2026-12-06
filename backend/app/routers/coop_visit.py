from datetime import date
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.core.dependencies import require_permission
from app.core.rbac import (
    PERM_ADVISOR_COOP_VISITS_READ,
    PERM_STAFF_COOP_VISITS_MANAGE,
)
from app.database import get_db
from app.schemas.coop_visit import (
    CoopVisitCreate,
    CoopVisitResponse,
    CoopVisitUpdate,
)
from app.services import coop_visit_service
from app.services.audit_service import record_audit


router = APIRouter(tags=["Cooperative Visits"])


@router.get(
    "/staffs/visits",
    response_model=list[CoopVisitResponse],
)
def get_staff_visits(
    internship_id: UUID | None = Query(default=None),
    visitor_role: Literal["staff", "advisor"] | None = Query(default=None),
    visitor_id: UUID | None = Query(default=None),
    status_filter: Literal["scheduled", "completed", "cancelled"] | None = Query(
        default=None, alias="status"
    ),
    from_date: date | None = Query(default=None),
    to_date: date | None = Query(default=None),
    current_user=Depends(require_permission(PERM_STAFF_COOP_VISITS_MANAGE)),
    db: Session = Depends(get_db),
):
    """List visits; filter with `status`, dates, visitor, or internship."""
    return coop_visit_service.list_staff_visits(
        db,
        current_user,
        internship_id,
        visitor_role,
        visitor_id,
        status_filter,
        from_date,
        to_date,
    )


@router.post(
    "/staffs/visits",
    response_model=CoopVisitResponse,
    status_code=201,
)
def create_staff_visit(
    data: CoopVisitCreate,
    http_request: Request,
    current_user=Depends(require_permission(PERM_STAFF_COOP_VISITS_MANAGE)),
    db: Session = Depends(get_db),
):
    result = coop_visit_service.create_visit(db, current_user, data)
    record_audit(
        db,
        current_user,
        http_request,
        "visit.create",
        target_type="coop_visit",
        target_id=result.visit_id,
        details={
            "internship_id": str(result.internship_id),
            "student_id": result.student_id,
            "visitor_role": result.visitor_role,
            "status": result.status,
        },
    )
    return result


@router.patch(
    "/staffs/visits/{visit_id}",
    response_model=CoopVisitResponse,
)
def update_staff_visit(
    visit_id: UUID,
    data: CoopVisitUpdate,
    http_request: Request,
    current_user=Depends(require_permission(PERM_STAFF_COOP_VISITS_MANAGE)),
    db: Session = Depends(get_db),
):
    result = coop_visit_service.update_visit(
        db, current_user, visit_id, data
    )
    record_audit(
        db,
        current_user,
        http_request,
        "visit.update",
        target_type="coop_visit",
        target_id=result.visit_id,
        details={
            "internship_id": str(result.internship_id),
            "student_id": result.student_id,
            "visitor_role": result.visitor_role,
            "status": result.status,
        },
    )
    return result


@router.delete("/staffs/visits/{visit_id}")
def delete_staff_visit(
    visit_id: UUID,
    http_request: Request,
    current_user=Depends(require_permission(PERM_STAFF_COOP_VISITS_MANAGE)),
    db: Session = Depends(get_db),
):
    result = coop_visit_service.delete_visit(db, current_user, visit_id)
    record_audit(
        db,
        current_user,
        http_request,
        "visit.delete",
        target_type="coop_visit",
        target_id=result["visit_id"],
        details={
            "internship_id": str(result["internship_id"]),
            "student_id": result["student_id"],
            "visitor_role": result["visitor_role"],
            "status": result["status"],
        },
    )
    return {"success": True, "visit_id": str(result["visit_id"])}


@router.get(
    "/advisors/me/visits",
    response_model=list[CoopVisitResponse],
)
def get_advisor_visits(
    status_filter: Literal["scheduled", "completed", "cancelled"] | None = Query(
        default=None, alias="status"
    ),
    current_user=Depends(require_permission(PERM_ADVISOR_COOP_VISITS_READ)),
    db: Session = Depends(get_db),
):
    """Visits of assigned placed students; filter with `status`."""
    return coop_visit_service.list_advisor_visits(
        db, current_user, status_filter
    )
