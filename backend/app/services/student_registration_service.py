"""R3: the student fills in GPAX and credits and attaches a transcript.

Name and student ID come from the roster row of the signed-in account and are
never read from the request. The system checks the typed numbers only; it does
not read the transcript. Staff decide later.
"""

import json
import logging
import re
from datetime import datetime, timezone
from decimal import Decimal
from uuid import uuid4

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.academic_year import current_academic_year
from app.core.identity import get_student_for_user
from app.models.cwie_setting import CwieSetting
from app.models.student import Student
from app.models.student_registration import StudentRegistration
from app.models.system_setting import SystemSetting
from app.schemas.student_registration import (
    MyRegistration,
    RegistrationCheck,
    RegistrationRecord,
    RegistrationRules,
    RegistrationWindow,
)
from app.services.storage_service import delete_file, upload_file

logger = logging.getLogger(__name__)

DEFAULT_MAX_UPLOAD_MB = 10
PDF_TYPE = "application/pdf"
PDF_MAGIC = b"%PDF-"
MAY_SUBMIT = ("not_registered", "rejected")
_GPAX = re.compile(r"\d(\.\d{1,2})?\Z", re.ASCII)
_CREDITS = re.compile(r"\d{1,4}\Z", re.ASCII)


def _refuse(code: int, name: str, message: str) -> HTTPException:
    return HTTPException(status_code=code, detail={"code": name, "message": message})


def _invalid(name: str, message: str) -> HTTPException:
    return _refuse(status.HTTP_422_UNPROCESSABLE_ENTITY, name, message)


def _aware(moment: datetime | None) -> datetime | None:
    # timestamptz comes back aware from Postgres; SQLite (tests) drops the zone.
    if moment is None or moment.tzinfo is not None:
        return moment
    return moment.replace(tzinfo=timezone.utc)


def _roster_row(db: Session, current_user: dict) -> Student:
    year = current_academic_year(db)
    student = get_student_for_user(db, current_user)
    if year is None or student.academic_year_id != year.year_id:
        raise _refuse(status.HTTP_404_NOT_FOUND, "not_on_roster", "ไม่พบรายชื่อของคุณในรอบปีการศึกษานี้")
    return student


def _setting(db: Session, year_id) -> CwieSetting | None:
    return db.query(CwieSetting).filter(CwieSetting.academic_year_id == year_id).first()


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


def _max_upload_mb(db: Session) -> int:
    row = db.get(SystemSetting, 1)
    return DEFAULT_MAX_UPLOAD_MB if row is None else row.max_upload_size_mb


def _latest(db: Session, student: Student) -> RegistrationRecord | None:
    row = (
        db.query(StudentRegistration)
        .filter(
            StudentRegistration.student_row_id == student.id,
            StudentRegistration.academic_year_id == student.academic_year_id,
        )
        .order_by(StudentRegistration.submitted_at.desc())
        .first()
    )
    if row is None:
        return None
    return RegistrationRecord(
        status=row.status,
        submitted_at=_aware(row.submitted_at),
        gpax=float(row.gpax),
        earned_credits=row.earned_credits,
        auto_check_passed=row.auto_check_passed,
        checks=json.loads(row.auto_check_notes or "[]"),
        review_note=row.review_note,
    )


def get_my_registration(db: Session, current_user: dict) -> MyRegistration:
    student = _roster_row(db, current_user)
    setting = _setting(db, student.academic_year_id)
    return MyRegistration(
        eligibility_status=student.eligibility_status,
        student_code=student.student_id,
        first_name=student.first_name,
        last_name=student.last_name,
        first_name_en=student.first_name_en,
        last_name_en=student.last_name_en,
        window=_window(setting, datetime.now(timezone.utc)),
        rules=RegistrationRules(
            min_gpax=None if setting is None or setting.min_gpax is None else float(setting.min_gpax),
            min_earned_credits=None if setting is None else setting.min_earned_credits,
            max_earned_credits=None if setting is None else setting.max_earned_credits,
        ),
        max_upload_mb=_max_upload_mb(db),
        latest=_latest(db, student),
    )


def _ensure_may_submit(eligibility: str) -> None:
    if eligibility == "approved":
        raise _refuse(status.HTTP_409_CONFLICT, "already_approved", "คำขอของคุณได้รับอนุมัติแล้ว")
    if eligibility not in MAY_SUBMIT:
        raise _refuse(status.HTTP_409_CONFLICT, "already_submitted", "คุณส่งคำขอแล้ว รอเจ้าหน้าที่ภาควิชาอนุมัติ")


def _parse_numbers(gpax: str, credits: str, setting: CwieSetting) -> tuple[Decimal, int]:
    if not _GPAX.match(gpax) or Decimal(gpax) > 4:
        raise _invalid("gpax", "GPAX ต้องอยู่ระหว่าง 0.00–4.00 ทศนิยมไม่เกิน 2 ตำแหน่ง")
    if not _CREDITS.match(credits):
        raise _invalid("earned_credits", "หน่วยกิตต้องเป็นเลขจำนวนเต็ม")
    earned = int(credits)
    # More than is possible by now is a typing mistake, not a failed rule.
    if setting.max_earned_credits is not None and earned > setting.max_earned_credits:
        raise _invalid("credits_over_max", f"หน่วยกิตสะสมต้องไม่เกิน {setting.max_earned_credits}")
    return Decimal(gpax), earned


def _check_transcript(filename: str, content_type: str, content: bytes, max_mb: int) -> None:
    if len(content) > max_mb * 1024 * 1024:
        raise _invalid("transcript_too_large", f"ไฟล์ใหญ่เกิน {max_mb} MB")
    is_pdf = (
        filename.lower().endswith(".pdf")
        and content_type.split(";")[0].strip().lower() == PDF_TYPE
        and content.startswith(PDF_MAGIC)
    )
    if not is_pdf:
        raise _invalid("transcript_not_pdf", "ไฟล์ต้องเป็น PDF เท่านั้น")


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


def submit_registration(
    db: Session,
    current_user: dict,
    *,
    gpax: str,
    earned_credits: str,
    transcript,
) -> MyRegistration:
    student = _roster_row(db, current_user)
    _ensure_may_submit(student.eligibility_status)
    setting = _setting(db, student.academic_year_id)
    if not _window(setting, datetime.now(timezone.utc)).is_open:
        raise _refuse(status.HTTP_403_FORBIDDEN, "window_closed", "ขณะนี้ไม่อยู่ในช่วงเปิดรับลงทะเบียน")

    gpax_value, credits_value = _parse_numbers(gpax.strip(), earned_credits.strip(), setting)
    max_mb = _max_upload_mb(db)
    # One byte past the limit is enough to know it is too big.
    content = transcript.file.read(max_mb * 1024 * 1024 + 1)
    _check_transcript(transcript.filename or "", transcript.content_type or "", content, max_mb)

    row_id, year_id = student.id, student.academic_year_id
    # Built from ids only; the name the browser sent is never part of a path.
    path = f"registrations/{year_id}/{row_id}/{uuid4().hex}.pdf"
    try:
        upload_file(path, content, PDF_TYPE, upsert=False)
    except Exception:
        logger.exception("Transcript upload failed")
        raise _refuse(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "storage_unavailable",
            "อัปโหลดไฟล์ไม่สำเร็จ กรุณาลองใหม่",
        ) from None

    try:
        # Lock the roster row and look again: two tabs may have sent together.
        locked = (
            db.query(Student)
            .filter(Student.id == row_id)
            .with_for_update()
            .populate_existing()
            .one()
        )
        _ensure_may_submit(locked.eligibility_status)
        checks = _auto_check(gpax_value, credits_value, setting)
        db.add(
            StudentRegistration(
                student_row_id=row_id,
                academic_year_id=year_id,
                gpax=gpax_value,
                earned_credits=credits_value,
                transcript_path=path,
                auto_check_passed=all(check.passed for check in checks),
                auto_check_notes=json.dumps([check.model_dump() for check in checks]),
            )
        )
        locked.eligibility_status = "pending"
        db.commit()
    except IntegrityError:
        db.rollback()
        _remove_quietly(path)
        raise _refuse(
            status.HTTP_409_CONFLICT, "already_submitted", "คุณส่งคำขอแล้ว รอเจ้าหน้าที่ภาควิชาอนุมัติ"
        ) from None
    except Exception:
        db.rollback()
        _remove_quietly(path)
        raise

    return get_my_registration(db, current_user)
