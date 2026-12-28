import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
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
        # No "one waiting request" rule (R25): anyone could then block a real student.
    )

    registration_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=text("gen_random_uuid()"),
    )
    # students.id, not students.student_id (that one is the 13-digit code).
    # NULL when the typed student ID is on no roster of that year.
    student_row_id = Column(
        Integer,
        ForeignKey("students.id", name="student_registrations_student_row_id_fkey", ondelete="RESTRICT"),
        nullable=True,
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
    # What the sender typed (R25). Written to the student record only on approval.
    email = Column(String(255), nullable=False, index=True)
    student_code = Column(String(13), nullable=False)
    first_name = Column(String(100), nullable=False)
    last_name = Column(String(100), nullable=False)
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
