"""Weekly timesheet: file and hours, mentor confirmation, staff reopen (R4, R12, R39).

The file is for the student, the active mentor and staff; the advisor sees hours only.
"""

import logging
from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi import HTTPException, UploadFile
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.identity import get_mentor_for_user, get_student_for_user
from app.models.internship import Internship
from app.models.mentor import Mentor
from app.models.mentor_assignment import MentorAssignment
from app.models.position import Position
from app.models.timesheet import Timesheet
from app.schemas.student_document import DocumentLink
from app.schemas.timesheet import TimesheetDecision, TimesheetResponse, TimesheetReviewRow
from app.services.storage_service import create_signed_download_url, delete_file, upload_file
from app.services.student_document_service import STUDENT_TYPES, _read
from app.services.week_service import (
    forbidden, is_late, not_found, refuse, require_note, require_same_version, utc, writable_week,
)

logger = logging.getLogger(__name__)


def _number(value) -> float | None:
    return None if value is None else float(value)


def response(row: Timesheet) -> TimesheetResponse:
    return TimesheetResponse(
        timesheet_id=row.timesheet_id, status=row.status,
        reported_hours=_number(row.reported_hours), approved_hours=_number(row.approved_hours),
        submitted_at=utc(row.submitted_at), late=is_late(row.submitted_at, row.period),
        review_note=row.review_note, updated_at=utc(row.updated_at),
    )


def _review_row(row: Timesheet) -> TimesheetReviewRow:
    position = row.internship.position
    company = position.company if position is not None else None
    return TimesheetReviewRow(
        **response(row).model_dump(),
        student_code=row.student.student_id,
        student_name=f"{row.student.first_name} {row.student.last_name}".strip(),
        company_name=company.company_name if company is not None else "",
        week_no=row.period.week_no, start_date=row.period.start_date, end_date=row.period.end_date,
        due_at=utc(row.period.student_deadline_at),
    )


def _locked(db: Session, **where) -> Timesheet | None:
    return db.query(Timesheet).filter_by(**where).with_for_update().first()


def _commit(db: Session, row: Timesheet) -> None:
    row.updated_at = datetime.now(timezone.utc)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise refuse("changed", "ข้อมูลถูกแก้จากที่อื่น กรุณาโหลดใหม่") from None
    db.refresh(row)


def _remove_quietly(path: str) -> None:
    try:
        delete_file(path)
    except Exception as error:
        logger.error("Unable to remove an unused file: %s", type(error).__name__)


def _link(path: str) -> DocumentLink:
    try:
        return DocumentLink(download_url=create_signed_download_url(path))
    except Exception as error:
        logger.error("Unable to sign a download: %s", type(error).__name__)
        raise HTTPException(status_code=502, detail="Unable to open the file") from None


def attach(db: Session, current_user: dict, period_id: UUID, file: UploadFile) -> TimesheetResponse:
    """A picked file is kept as a draft until the student sends it."""
    student, period = writable_week(db, current_user, period_id)
    row = _locked(db, period_id=period_id)
    if row is not None and row.status not in ("draft", "revision_requested"):
        raise refuse("locked", "ส่งแล้ว แก้ไขไม่ได้")
    content, kind = _read(db, file, STUDENT_TYPES, "PDF, JPG หรือ PNG")
    path = f"timesheets/{period.internship_id}/{period_id}/{uuid4().hex}{STUDENT_TYPES[kind][0]}"
    try:
        upload_file(path, content, kind, upsert=False)
    except Exception as error:
        logger.error("Timesheet upload failed: %s", type(error).__name__)
        raise HTTPException(status_code=502, detail="Unable to store the file") from None

    old = row.file_path if row is not None else None
    if row is None:
        row = Timesheet(timesheet_id=uuid4(), student_id=student.id, internship_id=period.internship_id,
                        period_id=period_id)
        db.add(row)
    row.file_path, row.status = path, "draft"
    try:
        _commit(db, row)
    except Exception:
        db.rollback()
        _remove_quietly(path)
        raise
    if old:
        _remove_quietly(old)
    return response(row)


def send(db: Session, current_user: dict, period_id: UUID, hours: float) -> TimesheetResponse:
    writable_week(db, current_user, period_id)
    row = _locked(db, period_id=period_id)
    if row is not None and row.status in ("submitted", "approved"):
        raise refuse("locked", "ส่งแล้ว แก้ไขไม่ได้")
    # After "ask for changes" the same file cannot be sent again.
    if row is None or row.status != "draft":
        raise refuse("no_file", "กรุณาแนบไฟล์ก่อนส่ง")
    row.reported_hours, row.status = hours, "submitted"
    row.submitted_at = row.submitted_at or datetime.now(timezone.utc)
    row.approved_hours = row.review_note = row.reviewed_by = row.reviewed_at = None
    _commit(db, row)
    return response(row)


def confirmed_hours(db: Session, internship_id: UUID) -> float:
    """Computed every time; no total is stored (R4)."""
    total = db.query(func.coalesce(func.sum(Timesheet.approved_hours), 0)).filter(
        Timesheet.internship_id == internship_id, Timesheet.status == "approved").scalar()
    return float(total)


def _mentored(db: Session, mentor: Mentor):
    return db.query(MentorAssignment.internship_id).join(Mentor, Mentor.mentor_id == MentorAssignment.mentor_id).filter(
        Mentor.user_id == mentor.user_id, MentorAssignment.status == "active")


def _require_mentor(db: Session, current_user: dict, row: Timesheet | None) -> Mentor:
    mentor = get_mentor_for_user(db, current_user)
    if row is None or row.status == "draft":
        raise not_found()
    if row.internship.status == "cancelled" or _mentored(db, mentor).filter(
            MentorAssignment.internship_id == row.internship_id).first() is None:
        raise forbidden()
    return mentor


def list_for_mentor(db: Session, current_user: dict, status: str | None) -> list[TimesheetReviewRow]:
    mentor = get_mentor_for_user(db, current_user)
    query = (
        db.query(Timesheet)
        .join(Internship, Timesheet.internship_id == Internship.internship_id)
        .options(joinedload(Timesheet.student), joinedload(Timesheet.period),
                 joinedload(Timesheet.internship).joinedload(Internship.position).joinedload(Position.company))
        .filter(Timesheet.status != "draft", Internship.status != "cancelled",
                Timesheet.internship_id.in_(_mentored(db, mentor)))
    )
    if status is not None:
        query = query.filter(Timesheet.status == status)
    return [_review_row(row) for row in query.order_by(Timesheet.submitted_at.desc()).all()]


def review(db: Session, current_user: dict, timesheet_id: UUID,
           data: TimesheetDecision) -> tuple[TimesheetResponse, int]:
    row = _locked(db, timesheet_id=timesheet_id)
    mentor = _require_mentor(db, current_user, row)
    if row.status != "submitted":
        raise refuse("wrong_status", "ใบลงเวลานี้ตรวจแล้ว")
    require_same_version(row, data.updated_at)
    if data.decision == "approved":
        hours = float(row.reported_hours) if data.approved_hours is None else data.approved_hours
        note = (data.note or "").strip() or None
        if hours != float(row.reported_hours):
            note = require_note(data.note)
        row.approved_hours, row.review_note = hours, note
    else:
        row.approved_hours, row.review_note = None, require_note(data.note)
    row.status = data.decision
    row.reviewed_by, row.reviewed_at = mentor.mentor_id, datetime.now(timezone.utc)
    _commit(db, row)
    return response(row), row.student_id


def reopen(db: Session, timesheet_id: UUID, reason: str) -> tuple[TimesheetResponse, str, float]:
    """Staff undo a wrong confirmation; the mentor confirms again (R39)."""
    reason = require_note(reason)
    row = _locked(db, timesheet_id=timesheet_id)
    if row is None or row.status == "draft":
        raise not_found()
    if row.status != "approved":
        raise refuse("wrong_status", "เปิดใหม่ได้เฉพาะใบที่ยืนยันแล้ว")
    old = float(row.approved_hours)
    row.status = "submitted"
    row.approved_hours = row.review_note = row.reviewed_by = row.reviewed_at = None
    _commit(db, row)
    return response(row), reason, old


def my_file(db: Session, current_user: dict, timesheet_id: UUID) -> DocumentLink:
    student = get_student_for_user(db, current_user)
    row = db.get(Timesheet, timesheet_id)
    if row is None or row.student_id != student.id:
        raise not_found()
    return _link(row.file_path)


def mentor_file(db: Session, current_user: dict, timesheet_id: UUID) -> DocumentLink:
    row = db.get(Timesheet, timesheet_id)
    _require_mentor(db, current_user, row)
    return _link(row.file_path)


def staff_file(db: Session, timesheet_id: UUID) -> DocumentLink:
    row = db.get(Timesheet, timesheet_id)
    if row is None or row.status == "draft":
        raise not_found()
    return _link(row.file_path)
