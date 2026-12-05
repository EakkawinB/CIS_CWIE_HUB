from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query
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


router = APIRouter(
    prefix="/staffs/registrations",
    tags=["Staff Registrations"],
)


@router.get("", response_model=list[RegistrationRequestResponse])
def get_registrations(
    registration_status: Literal[
        "pending",
        "approved",
        "rejected",
    ] | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    return list_registrations(db, registration_status)


@router.post(
    "/{request_id}/approve",
    response_model=RegistrationRequestResponse,
)
def approve(
    request_id: UUID,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    return approve_registration(db, current_user, request_id)


@router.post(
    "/{request_id}/reject",
    response_model=RegistrationRequestResponse,
)
def reject(
    request_id: UUID,
    data: RegistrationRejectRequest,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    return reject_registration(db, current_user, request_id, data.note)
