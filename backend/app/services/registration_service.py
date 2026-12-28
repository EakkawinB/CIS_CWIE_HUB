"""Registration requests and staff review.

A registration request never creates an account by itself: staff must approve
it, and only then are ``users`` and ``students.user_id`` linked. The role is
always set to ``student`` by the backend (never accepted from input).
"""

import logging
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.identity import get_staff_for_user
from app.models.registration import RegistrationRequest
from app.models.student import Student
from app.models.user import User
from app.schemas.registration import RegistrationRequestResponse
from app.services.storage_service import (
    create_signed_download_url,
    delete_file,
    upload_file,
)


MAX_TRANSCRIPT_SIZE = 5 * 1024 * 1024
ALLOWED_TRANSCRIPT_TYPES = {
    "application/pdf": (".pdf",),
    "image/jpeg": (".jpg", ".jpeg"),
    "image/png": (".png",),
}
DEFAULT_TRANSCRIPT_EXTENSION = {
    "application/pdf": ".pdf",
    "image/jpeg": ".jpg",
    "image/png": ".png",
}
MIN_GPAX = 2.25
TRANSCRIPT_MAGIC = {
    "application/pdf": (b"%PDF-",),
    "image/jpeg": (b"\xff\xd8\xff",),
    "image/png": (b"\x89PNG\r\n\x1a\n",),
}

logger = logging.getLogger(__name__)


def validate_transcript(
    filename: str | None,
    content_type: str | None,
    content: bytes,
) -> str:
    """Validate the transcript and return its safe extension."""
    normalized_type = (content_type or "").split(";")[0].strip().lower()
    if normalized_type not in ALLOWED_TRANSCRIPT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="ไฟล์ transcript ต้องเป็น PDF, JPG หรือ PNG",
        )

    extension = Path(filename or "").suffix.lower()
    if extension not in ALLOWED_TRANSCRIPT_TYPES[normalized_type]:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="นามสกุลไฟล์ไม่ตรงกับชนิดไฟล์",
        )

    if not content:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="ไฟล์ transcript ว่าง",
        )
    if len(content) > MAX_TRANSCRIPT_SIZE:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="ไฟล์ transcript ต้องมีขนาดไม่เกิน 5 MB",
        )

    if not content.startswith(TRANSCRIPT_MAGIC[normalized_type]):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="ไฟล์ไม่ใช่ PDF/รูปที่ถูกต้อง",
        )
    return DEFAULT_TRANSCRIPT_EXTENSION[normalized_type]


def _find_student_by_code(db: Session, student_code: str) -> Student | None:
    """Return the newest student row for a code.

    Student rows may be year-scoped in some deployments. Ordering by the
    integer primary key keeps this module working on the committed schema
    (one row per code) and still picks the newest row when years exist.
    """
    return (
        db.query(Student)
        .filter(Student.student_id == student_code)
        .order_by(Student.id.desc())
        .first()
    )


def _email_in_use(db: Session, email: str) -> bool:
    return (
        db.query(User.user_id)
        .filter(func.lower(User.email) == email.lower())
        .first()
        is not None
    )


def _pending_email_exists(db: Session, email: str) -> bool:
    return (
        db.query(RegistrationRequest.request_id)
        .filter(
            func.lower(RegistrationRequest.email) == email.lower(),
            RegistrationRequest.status == "pending",
        )
        .first()
        is not None
    )


_REGISTRATION_NOT_FOUND = (
    "ไม่พบข้อมูลนักศึกษาที่ตรงกับรหัสและอีเมลนี้ กรุณาติดต่อเจ้าหน้าที่"
)


def _email_matches_student(student: Student, email: str) -> bool:
    expected = (student.email or "").strip().lower()
    return bool(expected) and expected == email.strip().lower()


def create_registration(
    db: Session,
    student_code: str,
    full_name: str,
    email: str,
    declared_gpax: float | None,
    transcript_filename: str | None,
    transcript_content_type: str | None,
    transcript_content: bytes,
) -> RegistrationRequest:
    student_code = student_code.strip()
    full_name = full_name.strip()
    email = email.strip()
    if not student_code:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="กรุณากรอกรหัสนักศึกษา",
        )
    if not full_name:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="กรุณากรอกชื่อ-นามสกุล",
        )

    extension = validate_transcript(
        transcript_filename,
        transcript_content_type,
        transcript_content,
    )

    request_id = uuid4()
    storage_path = (
        f"registrations/{request_id}/transcript/"
        f"{uuid4().hex}{extension}"
    )
    # Upload first so no database row lock is held while Storage is called.
    try:
        upload_file(
            file_path=storage_path,
            file_content=transcript_content,
            content_type=transcript_content_type.split(";")[0].strip().lower(),
            upsert=False,
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="ไม่สามารถอัปโหลดไฟล์ transcript ได้",
        )

    try:
        student = _find_student_by_code(db, student_code)
        # Unknown code and "email does not belong to this student" must be
        # indistinguishable, otherwise outsiders can enumerate student codes
        # and register on behalf of someone else.
        if student is None or not _email_matches_student(student, email):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=_REGISTRATION_NOT_FOUND,
            )

        # Lock and re-read only after the upload finished.
        student = db.query(Student).filter(
            Student.id == student.id
        ).with_for_update().one()

        if student.gpax is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="ไม่พบค่า GPAX ในระบบ กรุณาติดต่อเจ้าหน้าที่",
            )
        if student.gpax < MIN_GPAX:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="GPAX ไม่ผ่านเกณฑ์",
            )

        if _email_in_use(db, email):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="อีเมลนี้มีบัญชีผู้ใช้อยู่แล้ว",
            )
        if _pending_email_exists(db, email):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="อีเมลนี้มีคำขอลงทะเบียนที่รอดำเนินการอยู่แล้ว",
            )

        existing = db.query(RegistrationRequest).filter(
            RegistrationRequest.student_code == student_code,
            RegistrationRequest.status.in_(("pending", "approved")),
        ).first()
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="มีคำขอลงทะเบียนที่รอดำเนินการหรืออนุมัติแล้ว",
            )

        request = RegistrationRequest(
            request_id=request_id,
            student_code=student_code,
            student_row_id=student.id,
            full_name=full_name,
            email=email,
            declared_gpax=declared_gpax,
            transcript_path=storage_path,
            status="pending",
        )
        db.add(request)
        db.commit()
    except HTTPException:
        db.rollback()
        _safe_delete(storage_path)
        raise
    except IntegrityError:
        db.rollback()
        _safe_delete(storage_path)
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="คำขอลงทะเบียนขัดแย้งกับข้อมูลที่มีอยู่",
        )
    except Exception:
        db.rollback()
        _safe_delete(storage_path)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="ไม่สามารถบันทึกคำขอลงทะเบียนได้",
        )

    db.refresh(request)
    return request


def _safe_delete(storage_path: str) -> None:
    try:
        delete_file(storage_path)
    except Exception:
        logger.warning(
            "Unable to delete registration transcript %s",
            storage_path,
            exc_info=True,
        )


def _transcript_url(request: RegistrationRequest) -> str | None:
    if not request.transcript_path:
        return request.transcript_url
    try:
        return create_signed_download_url(
            request.transcript_path,
            expires_in_seconds=3600,
        )
    except Exception:
        return request.transcript_url


def _to_response(request: RegistrationRequest) -> RegistrationRequestResponse:
    student = getattr(request, "student", None)
    response = RegistrationRequestResponse.model_validate(request)
    return response.model_copy(
        update={
            "transcript_url": _transcript_url(request),
            "recorded_gpax": student.gpax if student is not None else None,
        }
    )


def list_registrations(
    db: Session,
    status_filter: str | None,
    page: int | None = None,
    page_size: int | None = None,
) -> tuple[list[RegistrationRequestResponse], int]:
    """Return ``(items, total)``; paginate only when requested.

    Omitting both ``page`` and ``page_size`` keeps the original behaviour of
    returning every matching row, so the current frontend can keep reading a
    plain array.
    """
    query = db.query(RegistrationRequest).options(
        joinedload(RegistrationRequest.student)
    )
    if status_filter is not None:
        query = query.filter(RegistrationRequest.status == status_filter)

    total = query.count()
    query = query.order_by(RegistrationRequest.created_at.desc())
    if page is not None or page_size is not None:
        resolved_page = page or 1
        resolved_size = page_size or 50
        query = query.offset((resolved_page - 1) * resolved_size).limit(
            resolved_size
        )
    requests = query.all()
    return [_to_response(item) for item in requests], total


def _locked_request(
    db: Session,
    request_id: UUID,
) -> RegistrationRequest:
    request = db.query(RegistrationRequest).filter(
        RegistrationRequest.request_id == request_id
    ).with_for_update().first()
    if request is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="ไม่พบคำขอลงทะเบียน",
        )
    return request


def _ensure_pending(request: RegistrationRequest) -> None:
    if request.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="คำขอนี้ถูกตรวจสอบแล้ว",
        )


def approve_registration(
    db: Session,
    current_user: dict,
    request_id: UUID,
) -> RegistrationRequest:
    staff = get_staff_for_user(db, current_user)
    request = _locked_request(db, request_id)
    _ensure_pending(request)

    if _email_in_use(db, request.email):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="อีเมลนี้มีบัญชีผู้ใช้อยู่แล้ว",
        )

    if request.student_row_id is not None:
        student = db.query(Student).filter(
            Student.id == request.student_row_id
        ).with_for_update().first()
    else:
        student = _find_student_by_code(db, request.student_code)
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="ไม่พบข้อมูลนักศึกษา",
        )
    if student.user_id is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="นักศึกษานี้ผูกบัญชีผู้ใช้แล้ว",
        )

    user = User(
        user_id=uuid4(),
        email=request.email.strip(),
        role="student",
        is_active=True,
    )
    db.add(user)

    student.user_id = user.user_id
    request.status = "approved"
    request.review_note = None
    request.reviewed_by = staff.staff_id
    request.reviewed_at = datetime.now(timezone.utc)
    request.user_id = user.user_id

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="คำขอลงทะเบียนขัดแย้งกับข้อมูลที่มีอยู่",
        )
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="ไม่สามารถอนุมัติคำขอลงทะเบียนได้",
        )
    db.refresh(request)
    return request


def reject_registration(
    db: Session,
    current_user: dict,
    request_id: UUID,
    note: str | None,
) -> RegistrationRequest:
    staff = get_staff_for_user(db, current_user)
    request = _locked_request(db, request_id)
    _ensure_pending(request)

    request.status = "rejected"
    request.review_note = (note or "").strip() or None
    request.reviewed_by = staff.staff_id
    request.reviewed_at = datetime.now(timezone.utc)

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="ไม่สามารถปฏิเสธคำขอลงทะเบียนได้",
        )
    db.refresh(request)
    return request
