from sqlalchemy import (
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


# R7: the statuses that still hold one of the student's open applications.
OPEN_APPLICATION_STATUSES = (
    "pending_review",
    "interview_passed",
    "placement_offered",
)
APPLICATION_STATUSES = OPEN_APPLICATION_STATUSES + (
    "interview_rejected",
    "placement_rejected",
    "confirmed",
    "declined",
    "withdrawn",
)


def _one_of(values: tuple[str, ...]) -> str:
    return ", ".join(f"'{value}'" for value in values)


class StudentApplication(Base):
    __tablename__ = "student_applications"
    __table_args__ = (
        CheckConstraint(
            f"status IN ({_one_of(APPLICATION_STATUSES)})",
            name="ck_student_applications_status",
        ),
        CheckConstraint(
            "closed_reason IN ('position_full')",
            name="ck_student_applications_closed_reason",
        ),
        CheckConstraint(
            "end_date >= start_date",
            name="ck_student_applications_date_range",
        ),
        CheckConstraint(
            "outcome_recorded_by_role IN ('advisor', 'staff')",
            name="ck_student_applications_outcome_role",
        ),
        UniqueConstraint(
            "application_id",
            "student_id",
            "position_id",
            name="uq_student_applications_identity",
        ),
        Index(
            "uq_student_applications_one_open_per_position",
            "student_id",
            "position_id",
            unique=True,
            postgresql_where=text(f"status IN ({_one_of(OPEN_APPLICATION_STATUSES)})"),
            # Tests run on SQLite, which would otherwise make the pair unique outright.
            sqlite_where=text(f"status IN ({_one_of(OPEN_APPLICATION_STATUSES)})"),
        ),
        Index("ix_student_applications_student_id", "student_id"),
        Index("ix_student_applications_position_id", "position_id"),
        Index("ix_student_applications_status", "status"),
    )

    application_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    student_id = Column(
        Integer,
        ForeignKey("students.id"),
        nullable=False,
    )
    position_id = Column(
        UUID(as_uuid=True),
        ForeignKey("positions.position_id"),
        nullable=False,
    )
    status = Column(
        String(30),
        nullable=False,
        default="pending_review",
        server_default="pending_review",
    )
    # Set when the system, not a person, closed the application.
    closed_reason = Column(String(30), nullable=True)

    interview_at = Column(DateTime(timezone=True), nullable=True)
    interview_location = Column(String, nullable=True)
    # This student's dates, copied from the position when the place is offered.
    start_date = Column(Date, nullable=True)
    end_date = Column(Date, nullable=True)

    rejection_reason = Column(Text, nullable=True)
    # This application's own copy of a resume, if one was sent with it (R12).
    resume_path = Column(String(500), nullable=True)
    outcome_recorded_by = Column(
        UUID(as_uuid=True),
        ForeignKey("staffs.staff_id"),
        nullable=True,
    )
    outcome_recorded_by_role = Column(String(20), nullable=True)
    outcome_recorded_by_advisor_id = Column(
        UUID(as_uuid=True),
        ForeignKey("advisors.advisor_id"),
        nullable=True,
    )
    outcome_recorded_at = Column(DateTime(timezone=True), nullable=True)

    applied_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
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

    student = relationship("Student")
    position = relationship("Position")
    outcome_staff = relationship("Staff", foreign_keys="StudentApplication.outcome_recorded_by")
    outcome_advisor = relationship(
        "Advisor",
        foreign_keys=[outcome_recorded_by_advisor_id],
    )
    internship = relationship(
        "Internship",
        back_populates="application",
        uselist=False,
    )
