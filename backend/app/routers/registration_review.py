"""R3: the staff review queue and the registration window. Department staff only (R6)."""

from uuid import UUID

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.core.dependencies import require_role
from app.database import get_db
from app.schemas.registration_review import (
    ApproveRequest,
    Decision,
    Queue,
    RejectRequest,
    TranscriptLink,
    Window,
    WindowRequest,
)
from app.services import registration_review_service as service
from app.services.audit_service import record_audit

# `/staffs/registrations` belongs to the old request queue.
router = APIRouter(prefix="/staffs/student-registrations", tags=["Registration review"])
window_router = APIRouter(prefix="/staffs/registration-window", tags=["Registration review"])


@router.get("", response_model=Queue)
def read_queue(current_user: dict = Depends(require_role("staff")), db: Session = Depends(get_db)):
    return service.list_queue(db)


@router.get("/{registration_id}/transcript", response_model=TranscriptLink)
def read_transcript_link(
    registration_id: UUID, current_user: dict = Depends(require_role("staff")), db: Session = Depends(get_db)
):
    return TranscriptLink(url=service.transcript_link(db, registration_id))


async def _decide(
    db, current_user, http_request, registration_id, *, approved, reason=None, confirmed=False
) -> Decision:
    sent, audit = await service.decide(
        db, current_user, registration_id, approved=approved, reason=reason, confirmed=confirmed
    )
    record_audit(
        db,
        current_user,
        http_request,
        "eligibility.approve" if approved else "eligibility.reject",
        target_type="student_registration",
        target_id=registration_id,
        details={"email_sent": sent, **audit} if approved else {"email_sent": sent, "reason": reason},
    )
    return Decision(status="approved" if approved else "rejected", email_sent=sent)


@router.post("/{registration_id}/approve", response_model=Decision)
async def approve(
    registration_id: UUID,
    http_request: Request,
    body: ApproveRequest | None = None,
    current_user: dict = Depends(require_role("staff")),
    db: Session = Depends(get_db),
):
    confirmed = body is not None and body.confirm
    return await _decide(db, current_user, http_request, registration_id, approved=True, confirmed=confirmed)


@router.post("/{registration_id}/reject", response_model=Decision)
async def reject(
    registration_id: UUID,
    body: RejectRequest,
    http_request: Request,
    current_user: dict = Depends(require_role("staff")),
    db: Session = Depends(get_db),
):
    reason = service.clean_reason(body.reason)
    return await _decide(db, current_user, http_request, registration_id, approved=False, reason=reason)


@window_router.get("", response_model=Window)
def read_window(current_user: dict = Depends(require_role("staff")), db: Session = Depends(get_db)):
    return service.get_window(db)


@window_router.put("", response_model=Window)
def write_window(
    body: WindowRequest,
    http_request: Request,
    current_user: dict = Depends(require_role("staff")),
    db: Session = Depends(get_db),
):
    window, changes = service.set_window(db, current_user, body.opens_on, body.closes_on)
    record_audit(
        db,
        current_user,
        http_request,
        "cwie_settings.registration_window",
        target_type="cwie_settings",
        target_id=window.year_be,
        details=changes,
    )
    return window
