from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response
from sqlalchemy.orm import Session

from app.core.dependencies import require_role
from app.database import get_db
from app.schemas.registration import (
    RegistrationRejectRequest,
    RegistrationRequestResponse,
)
from app.services.registration_service import (
    approve_registration,
    list_registrations,
    reject_registration,
)
from app.services.audit_service import record_audit


router = APIRouter(
    prefix="/staffs/registrations",
    tags=["Staff Registrations"],
)


@router.get("", response_model=list[RegistrationRequestResponse])
def get_registrations(
    response: Response,
    registration_status: Literal[
        "pending",
        "approved",
        "rejected",
    ] | None = Query(default=None, alias="status"),
    page: int | None = Query(default=None, ge=1),
    page_size: int | None = Query(default=None, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    items, total = list_registrations(
        db,
        registration_status,
        page,
        page_size,
    )
    response.headers["X-Total-Count"] = str(total)
    if page is not None or page_size is not None:
        response.headers["X-Page"] = str(page or 1)
        response.headers["X-Page-Size"] = str(page_size or 50)
    return items


@router.post(
    "/{request_id}/approve",
    response_model=RegistrationRequestResponse,
)
def approve(
    request_id: UUID,
    http_request: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    result = approve_registration(db, current_user, request_id)
    record_audit(
        db,
        current_user,
        http_request,
        "registration.approve",
        target_type="registration_request",
        target_id=request_id,
        details={"status": result.status},
    )
    return result


@router.post(
    "/{request_id}/reject",
    response_model=RegistrationRequestResponse,
)
def reject(
    request_id: UUID,
    data: RegistrationRejectRequest,
    http_request: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    result = reject_registration(db, current_user, request_id, data.note)
    record_audit(
        db,
        current_user,
        http_request,
        "registration.reject",
        target_type="registration_request",
        target_id=request_id,
        details={"status": result.status},
    )
    return result
