"""Document types, student uploads and staff review (R12, R38)."""

import io
import logging
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import HTTPException, Request, UploadFile
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.identity import get_staff_for_user, get_student_for_user
from app.models.application import StudentApplication
from app.models.document import Document
from app.models.document_type import DocumentType
from app.models.internship import Internship
from app.models.student import Student
from app.models.student_document import StudentDocument
from app.schemas.student_document import (
    DocumentLink,
    DocumentTypeCreate,
    DocumentTypeUpdate,
    MyDocumentItem,
    MyDocuments,
    StaffDocumentResponse,
    StudentDocumentResponse,
)
from app.services.audit_service import record_audit
from app.services.position_capacity import not_cancelled
from app.services.registration_service import (
    ALLOWED_TRANSCRIPT_TYPES,
    DEFAULT_TRANSCRIPT_EXTENSION,
    TRANSCRIPT_MAGIC,
)
from app.services.storage_service import copy_file, create_signed_download_url, delete_file, upload_file
from app.services.student_registration_service import max_upload_mb

logger = logging.getLogger(__name__)

DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation"
# The folder inside the zip that tells a Word file from a spreadsheet.
OFFICE_FOLDER = {DOCX: "word/", XLSX: "xl/", PPTX: "ppt/"}
STUDENT_TYPES = ALLOWED_TRANSCRIPT_TYPES
TEMPLATE_TYPES = {"application/pdf": (".pdf",), DOCX: (".docx",), XLSX: (".xlsx",)}
EXTENSION = {**DEFAULT_TRANSCRIPT_EXTENSION, DOCX: ".docx", XLSX: ".xlsx", PPTX: ".pptx"}


def _refuse(code: str, message: str, status_code: int = 409) -> HTTPException:
    return HTTPException(status_code=status_code, detail={"code": code, "message": message})


def _not_found() -> HTTPException:
    return HTTPException(status_code=404, detail="Document not found")


def _is_office(content: bytes, folder: str) -> bool:
    # Only the list of names is read; nothing is unpacked.
    try:
        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            names = archive.namelist()
    except (zipfile.BadZipFile, OSError):
        return False
    return "[Content_Types].xml" in names and any(name.startswith(folder) for name in names)


def _read(db: Session, file: UploadFile, allowed: dict, wanted: str,
          limit_mb: int | None = None) -> tuple[bytes, str]:
    """Name, declared type and content must agree, within the upload limit (R12)."""
    limit = (limit_mb or max_upload_mb(db)) * 1024 * 1024
    content = file.file.read(limit + 1)
    kind = (file.content_type or "").split(";")[0].strip().lower()
    if (
        kind not in allowed
        or Path(file.filename or "").suffix.lower() not in allowed[kind]
        or len(content) > limit
        or not (_is_office(content, OFFICE_FOLDER[kind]) if kind in OFFICE_FOLDER
                else content.startswith(TRANSCRIPT_MAGIC[kind]))
    ):
        raise _refuse("file", f"แนบได้เฉพาะ {wanted} ไม่เกิน {limit // (1024 * 1024)} MB", 422)
    return content, kind


def _store(path: str, content: bytes, kind: str) -> None:
    try:
        upload_file(path, content, kind, upsert=False)
    except Exception as error:
        logger.error("Document upload failed: %s", type(error).__name__)
        raise HTTPException(status_code=502, detail="Unable to store the file") from None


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


# -- resumes -------------------------------------------------------------

def read_resume(db: Session, file: UploadFile) -> bytes:
    """A PDF within the upload limit (R12), for the profile and for one application."""
    limit = max_upload_mb(db) * 1024 * 1024
    if file.content_type != "application/pdf" or Path(file.filename or "").suffix.lower() != ".pdf":
        raise _refuse("file", "รองรับเฉพาะไฟล์ PDF", 400)
    content = file.file.read(limit + 1)
    if len(content) > limit:
        raise _refuse("file", f"ไฟล์ Resume ต้องมีขนาดไม่เกิน {limit // (1024 * 1024)} MB", 400)
    if not content.startswith(b"%PDF-") or b"%%EOF" not in content[-1024:]:
        raise _refuse("file", "ไฟล์ PDF ไม่ถูกต้อง", 400)
    return content


def keep_resume(db: Session, student_id: int, application_id: UUID, content: bytes | None) -> str:
    """The application's own copy: the file sent with it, else the one on the profile."""
    path = f"applications/{application_id}/resume.pdf"
    if content is not None:
        _store(path, content, "application/pdf")
        return path
    profile = db.query(Document.file_url).filter(
        Document.student_id == student_id, func.lower(Document.document_type) == "resume").first()
    if profile is None or not profile.file_url:
        raise _refuse("no_resume", "ยังไม่มี Resume ในโปรไฟล์")
    # Copied, not shared: replacing the profile resume deletes the old file.
    try:
        copy_file(profile.file_url, path)
    except Exception as error:
        logger.error("Resume copy failed: %s", type(error).__name__)
        raise HTTPException(status_code=502, detail="Unable to store the file") from None
    return path


def discard_resume(path: str) -> None:
    _remove_quietly(path)


def resume_link(db: Session, application_id: UUID, student_id: int | None = None) -> DocumentLink:
    """Staff pass no student; a student sees only their own."""
    query = db.query(StudentApplication.resume_path).filter(StudentApplication.application_id == application_id)
    if student_id is not None:
        query = query.filter(StudentApplication.student_id == student_id)
    row = query.first()
    if row is None or not row.resume_path:
        raise _not_found()
    return _link(row.resume_path)


# -- types ---------------------------------------------------------------

def list_types(db: Session) -> list[DocumentType]:
    return db.query(DocumentType).order_by(DocumentType.name).all()


def required_types(db: Session) -> list[DocumentType]:
    """What a student must have approved before confirming a placement (R38)."""
    return (
        db.query(DocumentType)
        .filter(DocumentType.is_active.is_(True), DocumentType.is_required.is_(True),
                DocumentType.kind == "upload")
        .order_by(DocumentType.name)
        .all()
    )


def document_gap(db: Session, student_id: int) -> tuple[bool, list[str]]:
    """Whether any document is required at all, and which are not approved yet."""
    required = required_types(db)
    approved = {
        row.document_type_id for row in db.query(StudentDocument.document_type_id).filter(
            StudentDocument.student_id == student_id, StudentDocument.status == "approved")
    }
    return bool(required), [row.name for row in required if row.document_type_id not in approved]


def _type(db: Session, type_id: UUID) -> DocumentType:
    row = db.get(DocumentType, type_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Document type not found")
    return row


def _save_type(db: Session, row: DocumentType) -> DocumentType:
    taken = _refuse("name_taken", "มีเอกสารชื่อนี้แล้ว")
    if row.kind == "template" and row.is_required:
        raise _refuse("template_not_required", "แม่แบบใช้ดาวน์โหลดเท่านั้น ตั้งเป็นเอกสารบังคับไม่ได้", 422)
    with db.no_autoflush:
        other = db.query(DocumentType.document_type_id).filter(
            func.lower(DocumentType.name) == row.name.lower(),
            DocumentType.document_type_id != row.document_type_id,
        ).first()
    if other is not None:
        raise taken
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise taken from None
    db.refresh(row)
    return row


def _audit_type(db, current_user, request, action: str, row: DocumentType) -> None:
    record_audit(db, current_user, request, action, target_type="document_type",
                 target_id=row.document_type_id,
                 details={"name": row.name, "kind": row.kind, "is_required": row.is_required,
                          "is_active": row.is_active, "template": row.template_name})


def create_type(db: Session, current_user: dict, request: Request, data: DocumentTypeCreate) -> DocumentType:
    values = data.model_dump()
    values["description"] = values["description"] or None
    row = DocumentType(document_type_id=uuid4(), is_active=True, **values)
    db.add(row)
    row = _save_type(db, row)
    _audit_type(db, current_user, request, "document_type.create", row)
    return row


def update_type(db: Session, current_user: dict, request: Request, type_id: UUID,
                data: DocumentTypeUpdate) -> DocumentType:
    row = _type(db, type_id)
    for name, value in data.model_dump(exclude_unset=True, exclude_none=True).items():
        setattr(row, name, value if value != "" else None)
    row = _save_type(db, row)
    _audit_type(db, current_user, request, "document_type.update", row)
    return row


def set_template(db: Session, current_user: dict, request: Request, type_id: UUID,
                 file: UploadFile) -> DocumentType:
    row = _type(db, type_id)
    content, kind = _read(db, file, TEMPLATE_TYPES, "PDF, DOCX หรือ XLSX")
    path = f"document-templates/{type_id}/{uuid4().hex}{EXTENSION[kind]}"
    _store(path, content, kind)
    old = row.template_path
    row.template_path, row.template_name = path, Path(file.filename).name[-255:]
    try:
        db.commit()
    except Exception:
        db.rollback()
        _remove_quietly(path)
        raise
    db.refresh(row)
    if old:
        _remove_quietly(old)
    _audit_type(db, current_user, request, "document_type.template", row)
    return row


def remove_template(db: Session, current_user: dict, request: Request, type_id: UUID) -> DocumentType:
    row = _type(db, type_id)
    old = row.template_path
    if old:
        row.template_path = row.template_name = None
        db.commit()
        db.refresh(row)
        _remove_quietly(old)
        _audit_type(db, current_user, request, "document_type.template", row)
    return row


def template_link(db: Session, type_id: UUID, active_only: bool) -> DocumentLink:
    row = _type(db, type_id)
    if not row.template_path or (active_only and not row.is_active):
        raise _not_found()
    return _link(row.template_path)


# -- student -------------------------------------------------------------

def _item(row: DocumentType, document: StudentDocument | None) -> MyDocumentItem:
    return MyDocumentItem(
        document_type_id=row.document_type_id, name=row.name, description=row.description, kind=row.kind,
        is_required=row.is_required, template_name=row.template_name,
        document=None if document is None else StudentDocumentResponse.model_validate(document),
    )


def list_mine(db: Session, current_user: dict) -> MyDocuments:
    student = get_student_for_user(db, current_user)
    mine = {
        row.document_type_id: row
        for row in db.query(StudentDocument).filter(StudentDocument.student_id == student.id)
    }
    types = db.query(DocumentType).filter(DocumentType.is_active.is_(True)).order_by(DocumentType.name).all()
    # A type that became required later is not asked of someone already placed (R38).
    missing = 0 if _placed(db, [student.id]) else sum(
        row.is_required and (mine.get(row.document_type_id) is None or mine[row.document_type_id].status != "approved")
        for row in types
    )
    return MyDocuments(items=[_item(row, mine.get(row.document_type_id)) for row in types],
                       missing_required=missing)


def _lock_student(db: Session, student_id: int) -> None:
    # The same lock confirming a placement takes: a review and a confirm cannot cross.
    db.query(Student.id).filter(Student.id == student_id).with_for_update().one()


def _mine(db: Session, student_id: int, type_id: UUID):
    return db.query(StudentDocument).filter(
        StudentDocument.student_id == student_id, StudentDocument.document_type_id == type_id)


APPROVED = ("approved", "เอกสารนี้อนุมัติแล้ว ส่งใหม่ไม่ได้ ติดต่อเจ้าหน้าที่ภาควิชา")


def _save_upload(db: Session, student: Student, type_id: UUID, path: str) -> str | None:
    """Point the row at the new file and return the one it replaces."""
    _lock_student(db, student.id)
    row = _mine(db, student.id, type_id).populate_existing().first()
    if row is None:
        row = StudentDocument(document_id=uuid4(), student_id=student.id, document_type_id=type_id)
        db.add(row)
    elif row.status == "approved":
        raise _refuse(*APPROVED)
    old = row.file_path
    row.file_path = path
    row.academic_year_id = student.academic_year_id
    row.status = "submitted"
    row.uploaded_at = datetime.now(timezone.utc)
    row.reviewed_by = row.review_comment = row.reviewed_at = None
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _refuse("changed", "เอกสารถูกแก้ไขพร้อมกัน ลองใหม่อีกครั้ง") from None
    return old


def upload(db: Session, current_user: dict, type_id: UUID, file: UploadFile) -> MyDocumentItem:
    student = get_student_for_user(db, current_user)
    doc_type = db.get(DocumentType, type_id)
    if doc_type is None or not doc_type.is_active or doc_type.kind != "upload":
        raise _not_found()
    content, kind = _read(db, file, STUDENT_TYPES, "PDF, JPG หรือ PNG")
    if _mine(db, student.id, type_id).filter(StudentDocument.status == "approved").first():
        raise _refuse(*APPROVED)
    # A server-made name: the sender's file name never reaches Storage.
    path = f"student-documents/{student.id}/{type_id}/{uuid4().hex}{EXTENSION[kind]}"
    _store(path, content, kind)
    try:
        old = _save_upload(db, student, type_id, path)
    except Exception:
        db.rollback()
        _remove_quietly(path)
        raise
    if old:
        _remove_quietly(old)
    return _item(doc_type, _mine(db, student.id, type_id).one())


def my_download(db: Session, current_user: dict, document_id: UUID) -> DocumentLink:
    student = get_student_for_user(db, current_user)
    row = db.query(StudentDocument).filter(
        StudentDocument.document_id == document_id, StudentDocument.student_id == student.id).first()
    if row is None:
        raise _not_found()
    return _link(row.file_path)


# -- staff ---------------------------------------------------------------

def _placed(db: Session, student_ids: list) -> set:
    rows = db.query(Internship.student_id).filter(Internship.student_id.in_(student_ids), not_cancelled())
    return {row.student_id for row in rows}


def _staff_response(document, student: Student, doc_type: DocumentType, placed: set) -> StaffDocumentResponse:
    return StaffDocumentResponse(
        **StudentDocumentResponse.model_validate(document).model_dump(),
        student_code=student.student_id,
        student_name=f"{student.first_name} {student.last_name}",
        type_name=doc_type.name,
        can_undo=document.status == "approved" and student.id not in placed,
    )


def _rows(db: Session):
    return (
        db.query(StudentDocument, Student, DocumentType)
        .join(Student, Student.id == StudentDocument.student_id)
        .join(DocumentType, DocumentType.document_type_id == StudentDocument.document_type_id)
    )


def list_for_review(db: Session, status: str) -> list[StaffDocumentResponse]:
    """Waiting files oldest first; decided ones newest first."""
    order = (StudentDocument.uploaded_at.asc() if status == "submitted"
             else StudentDocument.reviewed_at.desc())
    rows = _rows(db).filter(StudentDocument.status == status).order_by(order).all()
    placed = _placed(db, [student.id for _, student, _ in rows])
    return [_staff_response(*row, placed) for row in rows]


def staff_download(db: Session, document_id: UUID) -> DocumentLink:
    row = db.get(StudentDocument, document_id)
    if row is None:
        raise _not_found()
    return _link(row.file_path)


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def decide(db: Session, current_user: dict, request: Request, document_id: UUID,
           seen_uploaded_at: datetime, reason: str | None) -> StaffDocumentResponse:
    """Approve when there is no reason, otherwise send it back with one."""
    staff = get_staff_for_user(db, current_user)
    owner = db.query(StudentDocument.student_id).filter(StudentDocument.document_id == document_id).first()
    if owner is None:
        raise _not_found()
    _lock_student(db, owner.student_id)
    document, student, doc_type = (
        _rows(db).filter(StudentDocument.document_id == document_id).populate_existing().one())
    if _utc(document.uploaded_at) != _utc(seen_uploaded_at):
        raise _refuse("changed", "นักศึกษาส่งไฟล์ใหม่แล้ว เปิดดูอีกครั้งก่อนตัดสิน")
    placed = _placed(db, [student.id])
    before = document.status
    if before == "approved" and reason is not None:
        if student.id in placed:
            raise _refuse("confirmed", "นักศึกษายืนยันที่ฝึกแล้ว ถอนการอนุมัติไม่ได้")
    elif before != "submitted":
        raise _refuse("wrong_status", "เอกสารนี้ตรวจแล้ว")
    document.status = "approved" if reason is None else "rejected"
    document.review_comment = reason
    document.reviewed_by = staff.user_id
    document.reviewed_at = datetime.now(timezone.utc)
    db.commit()
    record_audit(db, current_user, request, "document.approve" if reason is None else "document.reject",
                 target_type="student_document", target_id=document_id,
                 details={"student": student.student_id, "type": doc_type.name, "from": before,
                          "to": document.status, "reason": reason})
    db.refresh(document)
    return _staff_response(document, student, doc_type, placed)
