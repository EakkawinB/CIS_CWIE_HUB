"""The student's mentor form and the staff invitation list (R5, R12).

The emailed link's endpoints need no sign-in and live in ``public.py``.
"""

from urllib.parse import quote
from uuid import UUID

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.config import settings
from app.core.dependencies import require_role
from app.database import get_db
from app.schemas.mentor_invitation import (
    EndMentorAssignment,
    InvitationRow,
    MentorDetails,
    StudentMentorResponse,
)
from app.services import mentor_invitation_service as invitations
from app.services.audit_service import record_audit
from app.services.email_service import get_email_service


router = APIRouter(tags=["Mentor Invitations"])


def _accept_link(token: str) -> str:
    # In the fragment, so no server or proxy log ever holds the token.
    base = (settings.FRONTEND_URL or "http://localhost:3000").rstrip("/")
    return f"{base}/mentor-invitation#token={quote(token)}"


@router.get("/students/me/mentor", response_model=StudentMentorResponse)
def get_my_mentor(current_user: dict = Depends(require_role("student")), db: Session = Depends(get_db)):
    return invitations.get_student_mentor(db, current_user)


@router.post("/students/me/mentor", response_model=StudentMentorResponse, status_code=status.HTTP_201_CREATED)
def submit_my_mentor(
    data: MentorDetails,
    http_request: Request,
    current_user: dict = Depends(require_role("student")),
    db: Session = Depends(get_db),
):
    result = invitations.submit_mentor(db, current_user, data)
    record_audit(db, current_user, http_request, "mentor_invitation.submit", target_type="mentor_invitation")
    return result


@router.get("/staffs/mentor-invitations", response_model=list[InvitationRow])
def get_invitations(current_user: dict = Depends(require_role("staff")), db: Session = Depends(get_db)):
    return invitations.list_invitations(db)


@router.post("/staffs/mentor-invitations/{invitation_id}/send", response_model=InvitationRow)
async def send_invitation(
    invitation_id: UUID,
    http_request: Request,
    current_user: dict = Depends(require_role("staff")),
    db: Session = Depends(get_db),
):
    """Send or send again. A mail that fails leaves the request waiting for review."""
    issued = invitations.issue_invitation(db, current_user, invitation_id)
    sent = await get_email_service().send_notice(
        issued.email,
        issued.subject,
        issued.lines,
        link=("ตอบรับเป็นพี่เลี้ยง", _accept_link(issued.token)),
        note=issued.note,
    )
    if not sent:
        invitations.return_to_review(db, issued.invitation_id, issued.token_hash)
    record_audit(
        db, current_user, http_request, "mentor_invitation.send",
        target_type="mentor_invitation", target_id=invitation_id, details={"email_sent": sent},
    )
    row = invitations.read_invitation(db, invitation_id)
    row.email_sent = sent
    return row


@router.post("/staffs/mentor-invitations/{invitation_id}/cancel", response_model=InvitationRow)
def cancel_invitation(
    invitation_id: UUID,
    http_request: Request,
    current_user: dict = Depends(require_role("staff")),
    db: Session = Depends(get_db),
):
    result = invitations.cancel_invitation(db, invitation_id)
    record_audit(
        db, current_user, http_request, "mentor_invitation.cancel",
        target_type="mentor_invitation", target_id=invitation_id,
    )
    return result


@router.post("/staffs/mentor-assignments/{assignment_id}/end", status_code=status.HTTP_204_NO_CONTENT)
def end_mentor_assignment(
    assignment_id: UUID,
    data: EndMentorAssignment,
    http_request: Request,
    current_user: dict = Depends(require_role("staff")),
    db: Session = Depends(get_db),
):
    invitations.end_assignment(db, current_user, assignment_id, data.reason)
    record_audit(
        db, current_user, http_request, "mentor_assignment.end",
        target_type="mentor_assignment", target_id=assignment_id, details={"reason": data.reason},
    )
