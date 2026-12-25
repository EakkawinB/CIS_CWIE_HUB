"""R3 step 6: department staff decide each registration and set the window.

One request at a time, no bulk approval. A decision is kept even when the
e-mail about it cannot be sent; the caller is told so.
"""

import json
import logging
import re
from datetime import date, datetime, time, timedelta, timezone
from uuid import UUID, uuid4

from fastapi import HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.academic_year import current_academic_year
from app.core.rbac import normalize_role
from app.models.cwie_setting import CwieSetting
from app.models.student import Student
from app.models.student_registration import StudentRegistration
from app.models.user import User
from app.models.user_role import UserRole
from app.schemas.registration_review import Queue, QueueItem, RosterRow, Window
from app.services.email_service import get_email_service
from app.services.storage_service import create_signed_download_url

logger = logging.getLogger(__name__)

BANGKOK = timezone(timedelta(hours=7))
TRANSCRIPT_LINK_SECONDS = 60
MAX_REASON = 500
_ID_IN_EMAIL = re.compile(r"s(\d{13})@", re.ASCII)
# A request with one of these is approved only after a second confirmation (R25).
CONFIRM_FIRST = frozenset({"name_differs", "email_differs", "email_not_id", "duplicate"})
_BLOCKED = {
    "already_approved": "นักศึกษารหัสนี้ได้รับอนุมัติแล้ว",
    "email_in_use": "อีเมลนี้เป็นของบัญชีอื่นแล้ว",
}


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


def _words(first: str, last: str) -> str:
    return " ".join(f"{first} {last}".split()).casefold()


def _roster_row(db: Session, request: StudentRegistration, *, lock: bool = False) -> Student | None:
    """The row with the typed student ID in the request's round (R25)."""
    query = db.query(Student).filter(
        Student.student_id == request.student_code,
        Student.academic_year_id == request.academic_year_id,
    )
    if lock:
        query = query.with_for_update().populate_existing()
    return query.first()


def _login_email(db: Session, roster: Student | None, typed: str) -> str:
    """The address an approval signs this person in with.

    The typed one proves nothing about who sent the form, so a student the department
    already has keeps their account's address, or else the roster's.
    """
    if roster is None:
        return typed
    if roster.user_id is not None:
        own = db.query(User).filter(User.user_id == roster.user_id).first()
        if own is not None:
            return own.email.strip().lower()
    return (roster.email or "").strip().lower() or typed


def _account_of(db: Session, roster: Student | None, email: str) -> tuple[User | None, bool]:
    """The account an approval would write to, and whether the address is someone else's."""
    holder = db.query(User).filter(func.lower(User.email) == email).first()
    own = None
    if roster is not None and roster.user_id is not None:
        own = db.query(User).filter(User.user_id == roster.user_id).first()
    if own is not None:
        return own, holder is not None and holder.user_id != own.user_id
    if holder is None:
        return None, False
    # An existing account may only be linked when it is a student with no other row this round.
    return holder, normalize_role(holder.role) != "student"


def _assess(
    db: Session, request: StudentRegistration, roster: Student | None
) -> tuple[list[str], str | None, User | None]:
    """What staff should look at, what forbids approval, and the account to write to."""
    email, code = request.email, request.student_code
    warnings = []
    if roster is None:
        warnings.append("not_on_roster")
    else:
        if _words(request.first_name, request.last_name) != _words(roster.first_name, roster.last_name):
            warnings.append("name_differs")
        if (roster.email or "").strip().lower() != email:
            warnings.append("email_differs")
    # A university student address carries the student ID: s<13 digits>@.
    named = _ID_IN_EMAIL.match(email)
    if named and named.group(1) != code:
        warnings.append("email_not_id")
    duplicate = (
        db.query(StudentRegistration.registration_id)
        .filter(
            StudentRegistration.academic_year_id == request.academic_year_id,
            StudentRegistration.status == "submitted",
            StudentRegistration.registration_id != request.registration_id,
            or_(StudentRegistration.student_code == code, StudentRegistration.email == email),
        )
        .first()
    )
    if duplicate is not None:
        warnings.append("duplicate")

    login = _login_email(db, roster, email)
    account, taken = _account_of(db, roster, login)
    other_row = db.query(Student.id).filter(
        Student.academic_year_id == request.academic_year_id,
        func.lower(Student.email) == login,
    )
    if roster is not None:
        other_row = other_row.filter(Student.id != roster.id)
    blocked = None
    if roster is not None and roster.eligibility_status == "approved":
        blocked = "already_approved"
    elif taken or other_row.first() is not None:
        blocked = "email_in_use"
    return warnings, blocked, account


def list_queue(db: Session) -> Queue:
    requests = (
        db.query(StudentRegistration)
        .filter(
            StudentRegistration.academic_year_id == _year(db).year_id,
            StudentRegistration.status == "submitted",
        )
        .order_by(StudentRegistration.submitted_at, StudentRegistration.student_code)
        .all()
    )
    items = []
    for request in requests:
        roster = _roster_row(db, request)
        warnings, blocked, _ = _assess(db, request, roster)
        items.append(
            QueueItem(
                registration_id=request.registration_id,
                student_code=request.student_code,
                first_name=request.first_name,
                last_name=request.last_name,
                email=request.email,
                gpax=float(request.gpax),
                earned_credits=request.earned_credits,
                auto_check_passed=request.auto_check_passed,
                checks=json.loads(request.auto_check_notes or "[]"),
                submitted_at=request.submitted_at,
                roster=None
                if roster is None
                else RosterRow(first_name=roster.first_name, last_name=roster.last_name, email=roster.email),
                warnings=warnings,
                blocked=blocked,
            )
        )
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


def _write_student(
    db: Session, request: StudentRegistration, roster: Student | None, account: User | None, login: str
) -> dict:
    """R25: approval is the only moment typed values reach the student records.

    An address already on file is never replaced (see `_login_email`).
    Returns the values it replaced, for the audit row.
    """
    if account is None:
        account = User(user_id=uuid4(), email=login, role="student", is_active=True, status="active")
        db.add(account)
        db.flush()
    if db.query(UserRole).filter(UserRole.user_id == account.user_id).first() is None:
        db.add(UserRole(user_id=account.user_id, role="student"))
    changes = {}

    if roster is None:
        roster = Student(
            student_id=request.student_code, academic_year_id=request.academic_year_id, is_active=True
        )
        db.add(roster)
    else:
        for field in ("first_name", "last_name"):
            old, new = getattr(roster, field), getattr(request, field)
            if old != new:
                changes[field] = {"old": old, "new": new}
    roster.user_id = account.user_id
    roster.email = roster.email or login
    roster.first_name = request.first_name
    roster.last_name = request.last_name
    roster.gpax = float(request.gpax)
    roster.eligibility_status = "approved"
    db.flush()
    request.student_row_id = roster.id
    return changes


async def decide(
    db: Session,
    current_user: dict,
    registration_id: UUID,
    *,
    approved: bool,
    reason: str | None = None,
    confirmed: bool = False,
) -> tuple[bool, dict]:
    """Record the decision, then tell the sender.

    Returns whether the e-mail went out, and what to add to the audit row.
    """
    request = _request_of_this_round(db, registration_id, lock=True)
    if request.status != "submitted":
        db.rollback()
        raise _refuse(status.HTTP_409_CONFLICT, "already_decided", "คำขอนี้ถูกตัดสินไปแล้ว")

    audit = {}
    try:
        # A student already on the roster hears the result at the address on file,
        # approved or not: the typed one proves nothing about who sent the form.
        roster = _roster_row(db, request, lock=approved)
        recipient = _login_email(db, roster, request.email)
        if approved:
            warnings, blocked, account = _assess(db, request, roster)
            if blocked:
                db.rollback()
                raise _refuse(status.HTTP_409_CONFLICT, blocked, _BLOCKED[blocked])
            if not confirmed and CONFIRM_FIRST.intersection(warnings):
                db.rollback()
                raise _refuse(
                    status.HTTP_409_CONFLICT, "needs_confirm", "ข้อมูลไม่ตรงกับรายชื่อ กรุณายืนยันอีกครั้ง"
                )
            audit = {"warnings": warnings, "changes": _write_student(db, request, roster, account, recipient)}

        request.status = "approved" if approved else "rejected"
        request.review_note = reason
        request.reviewed_by = _reviewer_id(db, current_user)
        request.reviewed_at = datetime.now(timezone.utc)
        name = f"{request.first_name} {request.last_name}"
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _refuse(
            status.HTTP_409_CONFLICT, "conflict", "ข้อมูลขัดกับข้อมูลที่มีอยู่ กรุณาโหลดหน้าใหม่"
        ) from None

    try:
        sent = bool(
            await get_email_service().send_registration_decision(recipient, name, approved=approved, reason=reason)
        )
    except Exception:
        logger.exception("The registration decision e-mail could not be sent")
        sent = False
    return sent, audit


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
