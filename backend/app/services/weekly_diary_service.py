"""Weekly diary: draft, send, advisor review, staff reopen (R12, R39)."""

from datetime import datetime, timezone
from uuid import UUID, uuid4

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.identity import get_advisor_for_user
from app.models.advisor_assignment import AdvisorStudentAssignment
from app.models.internship import Internship
from app.models.position import Position
from app.models.weekly_diary import WeeklyDiary
from app.schemas.weekly_diary import DiaryDecision, DiaryDraft, DiaryResponse, DiaryReviewRow
from app.services.week_service import (
    forbidden, is_late, not_found, refuse, require_note, require_same_version, utc, writable_week,
)


def response(row: WeeklyDiary) -> DiaryResponse:
    return DiaryResponse(
        diary_id=row.diary_id, work_content=row.work_content, problems=row.problems, status=row.status,
        submitted_at=utc(row.submitted_at), late=is_late(row.submitted_at, row.period),
        review_note=row.review_note, updated_at=utc(row.updated_at),
    )


def _review_row(row: WeeklyDiary) -> DiaryReviewRow:
    position = row.internship.position
    company = position.company if position is not None else None
    return DiaryReviewRow(
        **response(row).model_dump(),
        student_code=row.student.student_id,
        student_name=f"{row.student.first_name} {row.student.last_name}".strip(),
        company_name=company.company_name if company is not None else "",
        week_no=row.period.week_no, start_date=row.period.start_date, end_date=row.period.end_date,
        due_at=utc(row.period.student_deadline_at),
    )


def _locked(db: Session, **where) -> WeeklyDiary | None:
    return db.query(WeeklyDiary).filter_by(**where).with_for_update().first()


def _commit(db: Session, row: WeeklyDiary) -> None:
    # Set here, not by the database: it is the version a reviewer has to match.
    row.updated_at = datetime.now(timezone.utc)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise refuse("changed", "ข้อมูลถูกแก้จากที่อื่น กรุณาโหลดใหม่") from None
    db.refresh(row)


def save(db: Session, current_user: dict, period_id: UUID, data: DiaryDraft, send: bool) -> DiaryResponse:
    """Autosave (send=False) or send. The row is locked, so a late autosave cannot undo a send."""
    student, period = writable_week(db, current_user, period_id)
    row = _locked(db, period_id=period_id)
    if row is None:
        row = WeeklyDiary(diary_id=uuid4(), student_id=student.id, internship_id=period.internship_id,
                          period_id=period_id)
        db.add(row)
    elif row.status not in ("draft", "returned"):
        raise refuse("locked", "ส่งแล้ว แก้ไขไม่ได้")
    row.work_content, row.problems = data.work_content, data.problems
    row.status = "draft"
    if send:
        row.status = "submitted"
        row.submitted_at = row.submitted_at or datetime.now(timezone.utc)
        row.review_note = row.reviewed_by = row.reviewed_at = None
    _commit(db, row)
    return response(row)


def _assigned(db: Session, advisor_id: UUID):
    return db.query(AdvisorStudentAssignment.student_id).filter(
        AdvisorStudentAssignment.advisor_id == advisor_id, AdvisorStudentAssignment.status == "active")


def list_for_advisor(db: Session, current_user: dict, status: str | None) -> list[DiaryReviewRow]:
    """Sent diaries of the advisor's students. Not limited to the current year: a round spans two terms."""
    advisor = get_advisor_for_user(db, current_user)
    query = (
        db.query(WeeklyDiary)
        .join(Internship, WeeklyDiary.internship_id == Internship.internship_id)
        .options(joinedload(WeeklyDiary.student), joinedload(WeeklyDiary.period),
                 joinedload(WeeklyDiary.internship).joinedload(Internship.position).joinedload(Position.company))
        .filter(WeeklyDiary.status != "draft", Internship.status != "cancelled",
                WeeklyDiary.student_id.in_(_assigned(db, advisor.advisor_id)))
    )
    if status is not None:
        query = query.filter(WeeklyDiary.status == status)
    return [_review_row(row) for row in query.order_by(WeeklyDiary.submitted_at.desc()).all()]


def review(db: Session, current_user: dict, diary_id: UUID, data: DiaryDecision) -> tuple[DiaryResponse, int]:
    advisor = get_advisor_for_user(db, current_user)
    row = _locked(db, diary_id=diary_id)
    if row is None or row.status == "draft":
        raise not_found()
    if row.internship.status == "cancelled" or _assigned(db, advisor.advisor_id).filter(
            AdvisorStudentAssignment.student_id == row.student_id).first() is None:
        raise forbidden()
    if row.status != "submitted":
        raise refuse("wrong_status", "บันทึกนี้ตรวจแล้ว")
    require_same_version(row, data.updated_at)
    row.review_note = require_note(data.note) if data.decision == "returned" else (data.note or "").strip() or None
    row.status = data.decision
    row.reviewed_by, row.reviewed_at = advisor.advisor_id, datetime.now(timezone.utc)
    _commit(db, row)
    return response(row), row.student_id


def reopen(db: Session, diary_id: UUID, reason: str) -> tuple[DiaryResponse, str]:
    """Staff undo a wrong "acknowledged"; the advisor looks again (R39)."""
    reason = require_note(reason)
    row = _locked(db, diary_id=diary_id)
    if row is None or row.status == "draft":
        raise not_found()
    if row.status != "acknowledged":
        raise refuse("wrong_status", "เปิดใหม่ได้เฉพาะบันทึกที่รับแล้ว")
    row.status = "submitted"
    row.review_note = row.reviewed_by = row.reviewed_at = None
    _commit(db, row)
    return response(row), reason
