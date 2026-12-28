"""Company proposals (R12, R32): a student asks, department staff decide."""

import logging
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import HTTPException, Request, UploadFile
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.identity import get_staff_for_user, get_student_for_user
from app.models.company import Company
from app.models.company_proposal import CompanyProposal
from app.models.internship import Internship
from app.models.job_field import JobField
from app.models.position import Position
from app.models.student import Student
from app.schemas.company_proposal import (
    ProposalApprove,
    ProposalFields,
    ProposalResponse,
    StaffProposalResponse,
)
from app.services.position_capacity import not_cancelled
from app.services.audit_service import record_audit
from app.services.registration_service import (
    ALLOWED_TRANSCRIPT_TYPES as PROOF_TYPES,
    DEFAULT_TRANSCRIPT_EXTENSION as PROOF_EXTENSION,
    TRANSCRIPT_MAGIC as PROOF_MAGIC,
)
from app.services.storage_service import create_signed_download_url, delete_file, upload_file
from app.services.student_registration_service import max_upload_mb

logger = logging.getLogger(__name__)


def _refuse(code: str, message: str, status_code: int = 409) -> HTTPException:
    return HTTPException(status_code=status_code, detail={"code": code, "message": message})


def _check_job_field(db: Session, job_field_id: UUID | None) -> None:
    if job_field_id is None:
        return
    field = db.get(JobField, job_field_id)
    if field is None or not field.is_active:
        raise _refuse("job_field", "เลือกสายงานที่ยังใช้งานอยู่", 422)


def _response(db: Session, proposal: CompanyProposal, student: Student | None = None) -> ProposalResponse:
    field = db.get(JobField, proposal.job_field_id) if proposal.job_field_id else None
    values = {name: getattr(proposal, name, None) for name in ProposalResponse.model_fields}
    values["job_field_name"] = field.name if field else None
    values["has_attachment"] = bool(proposal.attachment_path)
    if student is None:
        return ProposalResponse(**values)
    return StaffProposalResponse(
        **values,
        student_code=student.student_id,
        student_name=f"{student.first_name} {student.last_name}",
    )


def list_mine(db: Session, current_user: dict) -> list[ProposalResponse]:
    student = get_student_for_user(db, current_user)
    rows = (
        db.query(CompanyProposal)
        .filter(CompanyProposal.student_id == student.id)
        .order_by(CompanyProposal.created_at.desc())
        .all()
    )
    return [_response(db, row) for row in rows]


def _pending(db: Session, student_id: int) -> bool:
    return (
        db.query(CompanyProposal.proposal_id)
        .filter(CompanyProposal.student_id == student_id, CompanyProposal.status == "pending")
        .first()
        is not None
    )


def _read_proof(db: Session, attachment: UploadFile) -> tuple[bytes, str]:
    """PDF, JPG or PNG within the upload limit; name, declared type and first bytes must agree."""
    limit = max_upload_mb(db)
    content = attachment.file.read(limit * 1024 * 1024 + 1)
    kind = (attachment.content_type or "").split(";")[0].strip().lower()
    if (
        kind not in PROOF_TYPES
        or Path(attachment.filename or "").suffix.lower() not in PROOF_TYPES[kind]
        or not content.startswith(PROOF_MAGIC[kind])
        or len(content) > limit * 1024 * 1024
    ):
        raise _refuse("attachment", f"แนบได้เฉพาะ PDF, JPG หรือ PNG ไม่เกิน {limit} MB", 422)
    return content, kind


def create(db: Session, current_user: dict, fields: ProposalFields, attachment: UploadFile | None) -> ProposalResponse:
    student = get_student_for_user(db, current_user)
    if db.query(Internship.internship_id).filter(Internship.student_id == student.id, not_cancelled()).first():
        raise _refuse("has_internship", "คุณมีที่ฝึกแล้ว")
    if _pending(db, student.id):
        raise _refuse("pending_exists", "มีข้อเสนอที่รอตรวจอยู่แล้ว")
    _check_job_field(db, fields.job_field_id)

    proposal = CompanyProposal(
        proposal_id=uuid4(),
        student_id=student.id,
        academic_year_id=student.academic_year_id,
        **fields.model_dump(),
    )
    if attachment is not None and attachment.filename:
        content, kind = _read_proof(db, attachment)
        # A server-made name: the sender's file name never reaches Storage.
        path = f"company-proposals/{proposal.proposal_id}/{uuid4().hex}{PROOF_EXTENSION[kind]}"
        try:
            upload_file(path, content, kind, upsert=False)
        except Exception as error:
            logger.error("Proposal attachment upload failed: %s", type(error).__name__)
            raise HTTPException(status_code=502, detail="Unable to store the file") from None
        proposal.attachment_path = path

    db.add(proposal)
    try:
        db.commit()
    except Exception as error:
        db.rollback()
        if proposal.attachment_path:
            _remove_quietly(proposal.attachment_path)
        if isinstance(error, IntegrityError):
            raise _refuse("pending_exists", "มีข้อเสนอที่รอตรวจอยู่แล้ว") from None
        raise
    db.refresh(proposal)
    return _response(db, proposal)


def _remove_quietly(path: str) -> None:
    try:
        delete_file(path)
    except Exception as error:
        logger.error("Unable to remove an unused attachment: %s", type(error).__name__)


def list_all(db: Session) -> list[StaffProposalResponse]:
    """Waiting ones first, oldest first; then the decided ones, newest first."""
    rows = (
        db.query(CompanyProposal, Student)
        .join(Student, Student.id == CompanyProposal.student_id)
        .order_by(CompanyProposal.created_at.desc())
        .all()
    )
    rows.sort(key=lambda row: (row[0].status != "pending",
                               row[0].created_at.timestamp() * (1 if row[0].status == "pending" else -1)))
    return [_response(db, proposal, student) for proposal, student in rows]


def _waiting(db: Session, proposal_id: UUID, student_id: int | None = None) -> CompanyProposal:
    # Locked: two clicks, or a cancel against a decision, must not both go through.
    query = db.query(CompanyProposal).filter(CompanyProposal.proposal_id == proposal_id)
    if student_id is not None:
        query = query.filter(CompanyProposal.student_id == student_id)
    proposal = query.with_for_update().first()
    if proposal is None:
        raise HTTPException(status_code=404, detail="Proposal not found")
    if proposal.status != "pending":
        raise _refuse("already_decided", "ข้อเสนอนี้ตรวจแล้ว")
    return proposal


def _decide(proposal: CompanyProposal, reviewer_id: UUID, status: str) -> None:
    proposal.status = status
    proposal.reviewed_by = reviewer_id
    proposal.reviewed_at = datetime.now(timezone.utc)


def approve(db: Session, current_user: dict, request: Request, proposal_id: UUID,
            data: ProposalApprove) -> StaffProposalResponse:
    staff = get_staff_for_user(db, current_user)
    proposal = _waiting(db, proposal_id)
    _check_job_field(db, data.job_field_id)

    if data.company_id is None:
        # The HR contact stays on the proposal; the company's own fields are for staff to fill.
        company = Company(company_id=uuid4(), company_name=proposal.company_name, address=proposal.address,
                          province=proposal.province, website=proposal.website)
        db.add(company)
        db.flush()
    else:
        company = db.get(Company, data.company_id)
        if company is None or not company.is_active or company.status != "active":
            raise _refuse("company_not_active", "เลือกบริษัทที่ใช้งานอยู่")

    position = Position(
        position_id=uuid4(),
        company_id=company.company_id,
        position_name=proposal.position_name,
        description=proposal.job_description,
        job_field_id=data.job_field_id or proposal.job_field_id,
        capacity=1,
        start_date=proposal.start_date,
        end_date=proposal.end_date,
        status="open",
        proposed_by_student_id=proposal.student_id,
    )
    db.add(position)
    db.flush()

    proposal.company_id = company.company_id
    proposal.position_id = position.position_id
    _decide(proposal, staff.user_id, "approved")
    db.commit()
    record_audit(db, current_user, request, "company_proposal.approve", "company_proposal", proposal_id,
                 details={"company_id": str(company.company_id), "position_id": str(position.position_id),
                          "new_company": data.company_id is None})
    return _response(db, proposal, db.get(Student, proposal.student_id))


def reject(db: Session, current_user: dict, request: Request, proposal_id: UUID,
           reason: str) -> StaffProposalResponse:
    staff = get_staff_for_user(db, current_user)
    proposal = _waiting(db, proposal_id)
    proposal.review_note = reason
    _decide(proposal, staff.user_id, "rejected")
    db.commit()
    record_audit(db, current_user, request, "company_proposal.reject", "company_proposal", proposal_id,
                 details={"reason": reason})
    return _response(db, proposal, db.get(Student, proposal.student_id))


def cancel(db: Session, current_user: dict, request: Request, proposal_id: UUID) -> ProposalResponse:
    student = get_student_for_user(db, current_user)
    proposal = _waiting(db, proposal_id, student.id)
    proposal.status = "cancelled"
    db.commit()
    record_audit(db, current_user, request, "company_proposal.cancel", "company_proposal", proposal_id)
    return _response(db, proposal)


def attachment_link(db: Session, proposal_id: UUID, student_id: int | None = None) -> str:
    """A short-lived address; `student_id` limits it to that student's own proposal."""
    query = db.query(CompanyProposal).filter(CompanyProposal.proposal_id == proposal_id)
    if student_id is not None:
        query = query.filter(CompanyProposal.student_id == student_id)
    proposal = query.first()
    if proposal is None or not proposal.attachment_path:
        raise HTTPException(status_code=404, detail="Attachment not found")
    try:
        return create_signed_download_url(proposal.attachment_path)
    except Exception as error:
        logger.error("Unable to sign an attachment address: %s", type(error).__name__)
        raise HTTPException(status_code=502, detail="Unable to open the file") from None
