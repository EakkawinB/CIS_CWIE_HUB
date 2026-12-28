from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.core.dependencies import require_role
from app.core.identity import get_student_for_user
from app.database import get_db
from app.models.job_field import JobField
from app.schemas.company_proposal import (
    AttachmentLink,
    ProposalApprove,
    ProposalFields,
    ProposalReject,
    ProposalResponse,
    StaffProposalResponse,
)
from app.schemas.job_field import JobFieldResponse
from app.services import company_proposal_service as service

# One router, so the role-guard contract test counts every route here.
router = APIRouter(tags=["Company proposals"])
MINE = "/me/company-proposals"
STAFF = "/staffs/company-proposals"


def _form(
    company_name: str = Form(...),
    address: str = Form(...),
    province: str = Form(...),
    website: str | None = Form(default=None),
    position_name: str = Form(...),
    job_field_id: UUID | None = Form(default=None),
    job_description: str = Form(...),
    contact_name: str = Form(...),
    contact_email: str = Form(...),
    contact_phone: str = Form(...),
    start_date: date = Form(...),
    end_date: date = Form(...),
) -> ProposalFields:
    """The form is multipart because of the attachment."""
    try:
        return ProposalFields(**locals())
    except ValidationError as error:
        raise HTTPException(
            status_code=422,
            detail=[{"loc": ["body", *item["loc"]], "msg": item["msg"]} for item in error.errors()],
        ) from None


@router.get(MINE, response_model=list[ProposalResponse])
def my_proposals(db: Session = Depends(get_db), current_user: dict = Depends(require_role("student"))):
    return service.list_mine(db, current_user)


@router.get(MINE + "/job-fields", response_model=list[JobFieldResponse])
def job_fields_to_pick(db: Session = Depends(get_db), current_user: dict = Depends(require_role("student"))):
    """Only the fields in use; the full list stays with staff (R30)."""
    return db.query(JobField).filter(JobField.is_active.is_(True)).order_by(JobField.name).all()


@router.post(MINE, response_model=ProposalResponse, status_code=status.HTTP_201_CREATED)
def send_proposal(
    fields: ProposalFields = Depends(_form),
    attachment: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("student")),
):
    return service.create(db, current_user, fields, attachment)


@router.post(MINE + "/{proposal_id}/cancel", response_model=ProposalResponse)
def cancel_proposal(proposal_id: UUID, request: Request, db: Session = Depends(get_db),
                    current_user: dict = Depends(require_role("student"))):
    return service.cancel(db, current_user, request, proposal_id)


@router.get(MINE + "/{proposal_id}/attachment", response_model=AttachmentLink)
def my_attachment(proposal_id: UUID, db: Session = Depends(get_db),
                  current_user: dict = Depends(require_role("student"))):
    student = get_student_for_user(db, current_user)
    return AttachmentLink(url=service.attachment_link(db, proposal_id, student.id))


@router.get(STAFF, response_model=list[StaffProposalResponse])
def all_proposals(db: Session = Depends(get_db), current_user: dict = Depends(require_role("staff"))):
    return service.list_all(db)


@router.post(STAFF + "/{proposal_id}/approve", response_model=StaffProposalResponse)
def approve_proposal(proposal_id: UUID, data: ProposalApprove, request: Request,
                     db: Session = Depends(get_db), current_user: dict = Depends(require_role("staff"))):
    return service.approve(db, current_user, request, proposal_id, data)


@router.post(STAFF + "/{proposal_id}/reject", response_model=StaffProposalResponse)
def reject_proposal(proposal_id: UUID, data: ProposalReject, request: Request,
                    db: Session = Depends(get_db), current_user: dict = Depends(require_role("staff"))):
    return service.reject(db, current_user, request, proposal_id, data.reason)


@router.get(STAFF + "/{proposal_id}/attachment", response_model=AttachmentLink)
def proposal_attachment(proposal_id: UUID, db: Session = Depends(get_db),
                        current_user: dict = Depends(require_role("staff"))):
    return AttachmentLink(url=service.attachment_link(db, proposal_id))
