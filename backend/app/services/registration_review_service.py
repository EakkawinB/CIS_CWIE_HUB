"""R3 step 6: department staff decide each registration and set the window.

One request at a time, no bulk approval. A decision is kept even when the
e-mail about it cannot be sent; the caller is told so.
"""

import json
import logging
from datetime import date, datetime, time, timedelta, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.academic_year import current_academic_year
from app.models.cwie_setting import CwieSetting
from app.models.student import Student
from app.models.student_registration import StudentRegistration
from app.models.user import User
from app.schemas.registration_review import Queue, QueueItem, Window
from app.services.email_service import get_email_service
from app.services.storage_service import create_signed_download_url

logger = logging.getLogger(__name__)

BANGKOK = timezone(timedelta(hours=7))
TRANSCRIPT_LINK_SECONDS = 60
MAX_REASON = 500


def _refuse(code: int, name: str, message: str) -> HTTPException:
    return HTTPException(status_code=code, detail={"code": name, "message": message})


def _year(db: Session):
    year = current_academic_year(db)
    if year is None:
        raise _refuse(status.HTTP_404_NOT_FOUND, "no_current_year", "ยังไม่ได้ตั้งรอบปีการศึกษาปัจจุบัน")
    return year


def _not_found() -> HTTPException:
    return _refuse(status.HTTP_404_NOT_FOUND, "not_found", "ไม่พบคำขอนี้ในรอบปัจจุบัน")


def _request_of_this_round(db: Session, registration_id: UUID, *, lock: bool = False) -> StudentRegistration:
    query = db.query(StudentRegistration).filter(
        StudentRegistration.registration_id == registration_id,
        StudentRegistration.academic_year_id == _year(db).year_id,
    )
    if lock:
        query = query.with_for_update().populate_existing()
    row = query.first()
    if row is None:
        raise _not_found()
    return row


def list_queue(db: Session) -> Queue:
    rows = (
        db.query(StudentRegistration, Student)
        .join(Student, Student.id == StudentRegistration.student_row_id)
        .filter(
            StudentRegistration.academic_year_id == _year(db).year_id,
            StudentRegistration.status == "submitted",
        )
        .order_by(StudentRegistration.submitted_at, Student.student_id)
        .all()
    )
    items = [
        QueueItem(
            registration_id=request.registration_id,
            student_code=student.student_id,
            first_name=student.first_name,
            last_name=student.last_name,
            gpax=float(request.gpax),
            earned_credits=request.earned_credits,
            auto_check_passed=request.auto_check_passed,
            checks=json.loads(request.auto_check_notes or "[]"),
            submitted_at=request.submitted_at,
        )
        for request, student in rows
    ]
    return Queue(items=items, total=len(items))


def transcript_link(db: Session, registration_id: UUID) -> str:
    path = _request_of_this_round(db, registration_id).transcript_path
    try:
        return create_signed_download_url(path, expires_in_seconds=TRANSCRIPT_LINK_SECONDS)
    except Exception:
        logger.exception("Could not sign a transcript link")
        raise _refuse(
            status.HTTP_503_SERVICE_UNAVAILABLE, "storage_unavailable", "เปิดไฟล์ไม่สำเร็จ กรุณาลองใหม่"
        ) from None


def clean_reason(reason: str) -> str:
    text = reason.strip()
    if not text or len(text) > MAX_REASON:
        raise _refuse(
            status.HTTP_422_UNPROCESSABLE_ENTITY, "reason", f"กรอกเหตุผลไม่เกิน {MAX_REASON} ตัวอักษร"
        )
    return text


def _reviewer_id(db: Session, current_user: dict):
    email = str(current_user.get("email") or "").strip().lower()
    user = db.query(User).filter(func.lower(User.email) == email).first()
    return None if user is None else user.user_id


async def decide(
    db: Session, current_user: dict, registration_id: UUID, *, approved: bool, reason: str | None = None
) -> bool:
    """Record the decision, then tell the student. Returns whether the e-mail went out."""
    request = _request_of_this_round(db, registration_id, lock=True)
    if request.status != "submitted":
        db.rollback()
        raise _refuse(status.HTTP_409_CONFLICT, "already_decided", "คำขอนี้ถูกตัดสินไปแล้ว")
    student = (
        db.query(Student)
        .filter(Student.id == request.student_row_id)
        .with_for_update()
        .populate_existing()
        .one()
    )

    decision = "approved" if approved else "rejected"
    request.status = decision
    request.review_note = reason
    request.reviewed_by = _reviewer_id(db, current_user)
    request.reviewed_at = datetime.now(timezone.utc)
    student.eligibility_status = decision
    if approved:
        student.gpax = float(request.gpax)
    recipient, name = student.email, f"{student.first_name} {student.last_name}"
    db.commit()

    try:
        return bool(
            await get_email_service().send_registration_decision(recipient, name, approved=approved, reason=reason)
        )
    except Exception:
        logger.exception("The registration decision e-mail could not be sent")
        return False


def _setting(db: Session, year_id) -> CwieSetting | None:
    return db.query(CwieSetting).filter(CwieSetting.academic_year_id == year_id).first()


def _local(moment: datetime | None) -> datetime | None:
    # timestamptz comes back aware from Postgres; SQLite (tests) drops the zone.
    if moment is None:
        return None
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(BANGKOK)


def _days(setting: CwieSetting | None) -> tuple[date | None, date | None]:
    opens = _local(setting.registration_opens_at) if setting else None
    closes = _local(setting.registration_closes_at) if setting else None
    return (
        None if opens is None else opens.date(),
        # The stored instant is the first one after the closing day.
        None if closes is None else (closes - timedelta(microseconds=1)).date(),
    )


def _thresholds_set(setting: CwieSetting | None) -> bool:
    return bool(setting and setting.min_gpax is not None and setting.min_earned_credits is not None)


def get_window(db: Session) -> Window:
    year = _year(db)
    setting = _setting(db, year.year_id)
    opens_on, closes_on = _days(setting)
    today = datetime.now(BANGKOK).date()
    return Window(
        year_be=year.year_be,
        opens_on=opens_on,
        closes_on=closes_on,
        is_open=bool(_thresholds_set(setting) and opens_on and closes_on and opens_on <= today <= closes_on),
        thresholds_set=_thresholds_set(setting),
    )


def set_window(db: Session, current_user: dict, opens_on: date | None, closes_on: date | None) -> tuple[Window, dict]:
    """Store the window and return it with the old and new days for the audit row."""
    if (opens_on is None) != (closes_on is None):
        raise _refuse(status.HTTP_422_UNPROCESSABLE_ENTITY, "both_dates", "กรอกวันเปิดและวันปิดให้ครบทั้งสองช่อง")
    if opens_on is not None and closes_on < opens_on:
        raise _refuse(status.HTTP_422_UNPROCESSABLE_ENTITY, "date_order", "วันปิดลงทะเบียนต้องไม่ก่อนวันเปิด")

    year = _year(db)
    setting = (
        db.query(CwieSetting)
        .filter(CwieSetting.academic_year_id == year.year_id)
        .with_for_update()
        .first()
    )
    # R3: registration cannot be opened while a threshold is unset.
    if opens_on is not None and not _thresholds_set(setting):
        raise _refuse(
            status.HTTP_409_CONFLICT, "thresholds_not_set", "ตั้งเกณฑ์ GPAX และหน่วยกิตขั้นต่ำก่อนเปิดรับลงทะเบียน"
        )
    old_opens, old_closes = _days(setting)
    if setting is not None:
        start = lambda day: datetime.combine(day, time(), tzinfo=BANGKOK).astimezone(timezone.utc)
        setting.registration_opens_at = None if opens_on is None else start(opens_on)
        setting.registration_closes_at = None if closes_on is None else start(closes_on + timedelta(days=1))
        setting.updated_by = _reviewer_id(db, current_user)
        db.commit()

    iso = lambda day: None if day is None else day.isoformat()
    changes = {
        "old": {"opens_on": iso(old_opens), "closes_on": iso(old_closes)},
        "new": {"opens_on": iso(opens_on), "closes_on": iso(closes_on)},
    }
    return get_window(db), changes
