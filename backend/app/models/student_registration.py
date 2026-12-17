import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID

from app.database import Base


class StudentRegistration(Base):
    """One submission of the R3 registration form; rows are kept as history."""

    __tablename__ = "student_registrations"
    __table_args__ = (
        CheckConstraint("gpax BETWEEN 0 AND 4", name="ck_student_registrations_gpax"),
        CheckConstraint("earned_credits >= 0", name="ck_student_registrations_earned_credits"),
        CheckConstraint(
            "status IN ('submitted', 'approved', 'rejected')",
            name="ck_student_registrations_status",
        ),
        Index(
            "uq_student_registrations_waiting",
            "student_row_id",
            "academic_year_id",
            unique=True,
            postgresql_where=text("status = 'submitted'"),
            sqlite_where=text("status = 'submitted'"),
        ),
    )

    registration_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=text("gen_random_uuid()"),
    )
    # students.id, not students.student_id (that one is the 13-digit code).
    student_row_id = Column(
        Integer,
        ForeignKey("students.id", name="student_registrations_student_row_id_fkey", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    academic_year_id = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "academic_years.year_id",
            name="student_registrations_academic_year_id_fkey",
            ondelete="RESTRICT",
        ),
        nullable=False,
        index=True,
    )
    gpax = Column(Numeric(3, 2), nullable=False)
    earned_credits = Column(Integer, nullable=False)
    transcript_path = Column(String(500), nullable=False)
    auto_check_passed = Column(Boolean, nullable=False)
    auto_check_notes = Column(Text, nullable=True)
    status = Column(
        String(20),
        nullable=False,
        default="submitted",
        server_default="submitted",
        index=True,
    )
    submitted_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
    )
    reviewed_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", name="student_registrations_reviewed_by_fkey", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    review_note = Column(Text, nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
