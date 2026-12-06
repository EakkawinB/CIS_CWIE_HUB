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


class WeeklyDiary(Base):
    """Weekly CWIE report submitted by a student and reviewed by an advisor."""

    __tablename__ = "weekly_diaries"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'approved', 'rejected')",
            name="ck_weekly_diaries_status",
        ),
        CheckConstraint(
            "week_end_date >= week_start_date",
            name="ck_weekly_diaries_week_range",
        ),
        CheckConstraint(
            "total_hours > 0 AND total_hours <= 168",
            name="ck_weekly_diaries_total_hours",
        ),
        CheckConstraint(
            "length(trim(work_content)) > 0",
            name="ck_weekly_diaries_work_content",
        ),
        UniqueConstraint(
            "internship_id",
            "week_start_date",
            name="uq_weekly_diaries_internship_week",
        ),
        Index("ix_weekly_diaries_student_id", "student_id"),
        Index("ix_weekly_diaries_status", "status"),
        Index("ix_weekly_diaries_reviewed_by", "reviewed_by"),
    )

    diary_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    student_id = Column(
        Integer,
        ForeignKey(
            "students.id",
            name="weekly_diaries_student_id_fkey",
        ),
        nullable=False,
    )
    internship_id = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "internships.internship_id",
            name="weekly_diaries_internship_id_fkey",
        ),
        nullable=False,
    )
    week_start_date = Column(Date, nullable=False)
    week_end_date = Column(Date, nullable=False)
    work_content = Column(Text, nullable=False)
    problems = Column(Text, nullable=True)
    total_hours = Column(Numeric(5, 2), nullable=False)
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
            "advisors.advisor_id",
            name="weekly_diaries_reviewed_by_fkey",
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
    reviewer = relationship("Advisor", foreign_keys=[reviewed_by])
