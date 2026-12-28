import uuid
from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, Column, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, func, text
from sqlalchemy.dialects.postgresql import UUID

from app.database import Base


def _fk(column: str, target: str, ondelete: str = "RESTRICT") -> ForeignKey:
    return ForeignKey(target, name=f"student_documents_{column}_fkey", ondelete=ondelete)


class StudentDocument(Base):
    """One row per student and type: a new file replaces the old one (R38)."""

    __tablename__ = "student_documents"
    __table_args__ = (
        CheckConstraint("status IN ('submitted', 'approved', 'rejected')", name="ck_student_documents_status"),
        CheckConstraint("status <> 'rejected' OR review_comment IS NOT NULL", name="ck_student_documents_reject_comment"),
        CheckConstraint("(status = 'submitted') = (reviewed_at IS NULL)", name="ck_student_documents_reviewed"),
        UniqueConstraint("student_id", "document_type_id", name="uq_student_documents_student_type"),
    )

    document_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4,
                         server_default=text("gen_random_uuid()"))
    student_id = Column(Integer, _fk("student_id", "students.id"), nullable=False)
    document_type_id = Column(UUID(as_uuid=True), _fk("document_type_id", "document_types.document_type_id"),
                              nullable=False, index=True)
    academic_year_id = Column(UUID(as_uuid=True), _fk("academic_year_id", "academic_years.year_id"),
                              nullable=False, index=True)
    file_path = Column(String(500), nullable=False)
    status = Column(String(10), nullable=False, default="submitted", server_default="submitted", index=True)
    uploaded_at = Column(DateTime(timezone=True), nullable=False,
                         default=lambda: datetime.now(timezone.utc), server_default=func.now())
    reviewed_by = Column(UUID(as_uuid=True), _fk("reviewed_by", "users.user_id", "SET NULL"), index=True)
    review_comment = Column(Text)
    reviewed_at = Column(DateTime(timezone=True))
