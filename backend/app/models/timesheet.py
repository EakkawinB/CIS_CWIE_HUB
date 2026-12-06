from sqlalchemy import (
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class Timesheet(Base):
    """Weekly CWIE work log submitted by a student and reviewed by a mentor."""

    __tablename__ = "timesheets"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'approved', 'rejected')",
            name="ck_timesheets_status",
        ),
        CheckConstraint(
            "week_end_date >= week_start_date",
            name="ck_timesheets_week_range",
        ),
        CheckConstraint(
            "total_hours > 0 AND total_hours <= 168",
            name="ck_timesheets_total_hours",
        ),
        UniqueConstraint(
            "internship_id",
            "week_start_date",
            name="uq_timesheets_internship_week",
        ),
        Index("ix_timesheets_student_id", "student_id"),
        Index("ix_timesheets_status", "status"),
        Index("ix_timesheets_reviewed_by", "reviewed_by"),
    )

    timesheet_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    student_id = Column(
        Integer,
        ForeignKey(
            "students.id",
            name="timesheets_student_id_fkey",
        ),
        nullable=False,
    )
    internship_id = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "internships.internship_id",
            name="timesheets_internship_id_fkey",
        ),
        nullable=False,
    )
    week_start_date = Column(Date, nullable=False)
    week_end_date = Column(Date, nullable=False)
    total_hours = Column(Numeric(5, 2), nullable=False)
    description = Column(Text, nullable=True)
    status = Column(
        String(20),
        nullable=False,
        default="pending",
        server_default="pending",
    )
    review_note = Column(Text, nullable=True)
    reviewed_by = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "mentors.mentor_id",
            name="timesheets_reviewed_by_fkey",
            ondelete="SET NULL",
        ),
        nullable=True,
    )
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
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
    internship = relationship("Internship")
    reviewer = relationship("Mentor", foreign_keys=[reviewed_by])
