"""Self-registration requests reviewed by staff before an account exists."""

from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


REGISTRATION_STATUSES = ("pending", "approved", "rejected")


class RegistrationRequest(Base):
    __tablename__ = "registration_requests"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'approved', 'rejected')",
            name="ck_registration_requests_status",
        ),
        Index("ix_registration_requests_status", "status"),
        Index("ix_registration_requests_student_code", "student_code"),
        Index("ix_registration_requests_email", "email"),
        Index(
            "uq_registration_requests_active_student_code",
            "student_code",
            unique=True,
            postgresql_where=text("status IN ('pending', 'approved')"),
        ),
        Index(
            "uq_registration_requests_pending_email",
            "email",
            unique=True,
            postgresql_where=text("status = 'pending'"),
        ),
    )

    request_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    student_code = Column(String(20), nullable=False)
    student_row_id = Column(
        Integer,
        ForeignKey("students.id"),
        nullable=True,
    )
    full_name = Column(String(200), nullable=False)
    email = Column(String(255), nullable=False)
    declared_gpax = Column(Float, nullable=True)
    transcript_path = Column(String, nullable=True)
    transcript_url = Column(String, nullable=True)
    status = Column(
        String(20),
        nullable=False,
        default="pending",
        server_default="pending",
    )
    review_note = Column(Text, nullable=True)
    reviewed_by = Column(
        UUID(as_uuid=True),
        ForeignKey("staffs.staff_id"),
        nullable=True,
    )
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id"),
        nullable=True,
    )
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    student = relationship("Student", foreign_keys=[student_row_id])
    reviewer = relationship("Staff", foreign_keys=[reviewed_by])
    user = relationship("User", foreign_keys=[user_id])
