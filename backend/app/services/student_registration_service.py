"""R25: the public registration form.

Nobody is signed in, so nothing here says whether an address, name or student ID
is on the roster, and nothing is written to the student records. Department
staff decide later; the system checks the typed numbers only and does not read
the transcript.
"""

import json
import logging
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
from uuid import uuid4

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core import email_domains
from app.core.academic_year import current_academic_year
from app.models.cwie_setting import CwieSetting
from app.models.student import Student
from app.models.student_registration import StudentRegistration
from app.schemas.student_registration import (
    RegistrationCheck,
    RegistrationForm,
    RegistrationReceipt,
    RegistrationRules,
    RegistrationWindow,
)
from app.services import system_setting_service
from app.services.storage_service import delete_file, upload_file

logger = logging.getLogger(__name__)

PDF_TYPE = "application/pdf"
PDF_MAGIC = b"%PDF-"
_EMAIL = re.compile(r"[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,190}\Z")
_STUDENT_CODE = re.compile(r"\d{13}\Z", re.ASCII)
_GPAX = re.compile(r"\d(\.\d{1,2})?\Z", re.ASCII)
_CREDITS = re.compile(r"\d{1,4}\Z", re.ASCII)
MAX_NAME = 100


def refuse(code: int, name: str, message: str) -> HTTPException:
    return HTTPException(status_code=code, detail={"code": name, "message": message})


def invalid(name: str, message: str) -> HTTPException:
    return refuse(status.HTTP_422_UNPROCESSABLE_ENTITY, name, message)


def too_large(max_mb: int) -> HTTPException:
    return invalid("transcript_too_large", f"ไฟล์ใหญ่เกิน {max_mb} MB")


def _aware(moment: datetime | None) -> datetime | None:
    # timestamptz comes back aware from Postgres; SQLite (tests) drops the zone.
    if moment is None or moment.tzinfo is not None:
        return moment
    return moment.replace(tzinfo=timezone.utc)


def _current(db: Session):
    """This round and its settings; either is None until it has been set up."""
    year = current_academic_year(db)
    setting = None
    if year is not None:
        setting = db.query(CwieSetting).filter(CwieSetting.academic_year_id == year.year_id).first()
    return year, setting


def _window(setting: CwieSetting | None, now: datetime) -> RegistrationWindow:
    opens = _aware(setting.registration_opens_at) if setting else None
    closes = _aware(setting.registration_closes_at) if setting else None
    # R3: registration cannot be opened while a threshold is unset.
    is_open = bool(
        opens
        and closes
        and setting.min_gpax is not None
        and setting.min_earned_credits is not None
        and opens <= now < closes
    )
    return RegistrationWindow(is_open=is_open, opens_at=opens, closes_at=closes)


def max_upload_mb(db: Session) -> int:
    return system_setting_service.get_settings(db).max_upload_size_mb


def get_form(db: Session) -> RegistrationForm:
    _, setting = _current(db)
    return RegistrationForm(
        window=_window(setting, datetime.now(timezone.utc)),
        rules=RegistrationRules(
            min_gpax=None if setting is None or setting.min_gpax is None else float(setting.min_gpax),
            min_earned_credits=None if setting is None else setting.min_earned_credits,
            max_earned_credits=None if setting is None else setting.max_earned_credits,
        ),
        max_upload_mb=max_upload_mb(db),
    )


def ensure_open(db: Session) -> None:
    if not get_form(db).window.is_open:
        raise refuse(status.HTTP_403_FORBIDDEN, "window_closed", "ขณะนี้ไม่อยู่ในช่วงเปิดรับลงทะเบียน")


def clean_email(value: str) -> str:
    email = value.strip().lower()
    if not _EMAIL.match(email) or not email_domains.is_allowed(email):
        raise invalid("email", "ใช้อีเมลมหาวิทยาลัยเท่านั้น")
    return email


def clean_name(value: str, field: str) -> str:
    name = value.strip()
    if not name or len(name) > MAX_NAME or not name.isprintable():
        raise invalid(field, f"กรอกชื่อและนามสกุลไม่เกิน {MAX_NAME} ตัวอักษร")
    return name


def _parse_numbers(gpax: str, credits: str, setting: CwieSetting) -> tuple[Decimal, int]:
    if not _GPAX.match(gpax) or Decimal(gpax) > 4:
        raise invalid("gpax", "GPAX ต้องอยู่ระหว่าง 0.00–4.00 ทศนิยมไม่เกิน 2 ตำแหน่ง")
    if not _CREDITS.match(credits):
        raise invalid("earned_credits", "หน่วยกิตต้องเป็นเลขจำนวนเต็ม")
    earned = int(credits)
    # More than is possible by now is a typing mistake, not a failed rule.
    if setting.max_earned_credits is not None and earned > setting.max_earned_credits:
        raise invalid("credits_over_max", f"หน่วยกิตสะสมต้องไม่เกิน {setting.max_earned_credits}")
    return Decimal(gpax), earned


def _check_transcript(filename: str, content_type: str, content: bytes, max_mb: int) -> None:
    if len(content) > max_mb * 1024 * 1024:
        raise too_large(max_mb)
    is_pdf = (
        filename.lower().endswith(".pdf")
        and content_type.split(";")[0].strip().lower() == PDF_TYPE
        and content.startswith(PDF_MAGIC)
    )
    if not is_pdf:
        raise invalid("transcript_not_pdf", "ไฟล์ต้องเป็น PDF เท่านั้น")


def _auto_check(gpax: Decimal, credits: int, setting: CwieSetting) -> list[RegistrationCheck]:
    # The window is only open when both thresholds are set.
    return [
        RegistrationCheck(
            rule="min_earned_credits",
            passed=credits >= setting.min_earned_credits,
            value=credits,
            limit=setting.min_earned_credits,
        ),
        RegistrationCheck(
            rule="min_gpax",
            passed=gpax >= Decimal(str(setting.min_gpax)),
            value=float(gpax),
            limit=float(setting.min_gpax),
        ),
    ]


def _remove_quietly(path: str) -> None:
    try:
        delete_file(path)
    except Exception:
        logger.exception("Could not remove an unused transcript from storage")


@dataclass(frozen=True)
class Submission:
    """A request that passed every check and may be stored."""

    year_id: object
    email: str
    student_code: str
    first_name: str
    last_name: str
    gpax: Decimal
    earned_credits: int
    checks: list[RegistrationCheck]
    content: bytes
    max_upload_mb: int


def read_submission(
    db: Session,
    *,
    email: str,
    student_code: str,
    first_name: str,
    last_name: str,
    gpax: str,
    earned_credits: str,
    transcript,
) -> Submission:
    """Check everything that was sent; nothing is stored yet."""
    ensure_open(db)
    year, setting = _current(db)
    address = clean_email(email)
    code = student_code.strip()
    if not _STUDENT_CODE.match(code):
        raise invalid("student_code", "รหัสนักศึกษาต้องเป็นตัวเลข 13 หลัก")
    first = clean_name(first_name, "first_name")
    last = clean_name(last_name, "last_name")
    gpax_value, credits_value = _parse_numbers(gpax.strip(), earned_credits.strip(), setting)
    max_mb = max_upload_mb(db)
    # One byte past the limit is enough to know it is too big.
    content = transcript.file.read(max_mb * 1024 * 1024 + 1)
    _check_transcript(transcript.filename or "", transcript.content_type or "", content, max_mb)
    return Submission(
        year_id=year.year_id,
        email=address,
        student_code=code,
        first_name=first,
        last_name=last,
        gpax=gpax_value,
        earned_credits=credits_value,
        checks=_auto_check(gpax_value, credits_value, setting),
        content=content,
        max_upload_mb=max_mb,
    )


def save_submission(db: Session, sent: Submission) -> RegistrationReceipt:
    # For the staff queue only; the answer to the sender is the same either way.
    roster = (
        db.query(Student.id)
        .filter(Student.student_id == sent.student_code, Student.academic_year_id == sent.year_id)
        .first()
    )
    # Built from ids only; nothing the sender typed is part of a path.
    path = f"registrations/{sent.year_id}/{uuid4().hex}.pdf"
    try:
        upload_file(path, sent.content, PDF_TYPE, upsert=False)
    except Exception:
        logger.exception("Transcript upload failed")
        raise refuse(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "storage_unavailable",
            "อัปโหลดไฟล์ไม่สำเร็จ กรุณาลองใหม่",
        ) from None

    submitted_at = datetime.now(timezone.utc)
    try:
        db.add(
            StudentRegistration(
                student_row_id=None if roster is None else roster.id,
                academic_year_id=sent.year_id,
                email=sent.email,
                student_code=sent.student_code,
                first_name=sent.first_name,
                last_name=sent.last_name,
                gpax=sent.gpax,
                earned_credits=sent.earned_credits,
                transcript_path=path,
                auto_check_passed=all(check.passed for check in sent.checks),
                auto_check_notes=json.dumps([check.model_dump() for check in sent.checks]),
                submitted_at=submitted_at,
            )
        )
        db.commit()
    except Exception:
        db.rollback()
        _remove_quietly(path)
        raise

    return RegistrationReceipt(
        submitted_at=submitted_at,
        gpax=float(sent.gpax),
        earned_credits=sent.earned_credits,
        checks=sent.checks,
        max_upload_mb=sent.max_upload_mb,
    )
