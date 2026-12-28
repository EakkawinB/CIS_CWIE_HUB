from sqlalchemy import (
    CheckConstraint,
    Column,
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


class WeeklyDiary(Base):
    """One week's report: written by the student, reviewed by the advisor."""

    __tablename__ = "weekly_diaries"
    __table_args__ = (
        CheckConstraint("status IN ('draft', 'submitted', 'acknowledged', 'returned')",
                        name="ck_weekly_diaries_status"),
        CheckConstraint("status = 'draft' OR length(trim(work_content)) > 0",
                        name="ck_weekly_diaries_work_content"),
        CheckConstraint("status = 'draft' OR submitted_at IS NOT NULL", name="ck_weekly_diaries_sent"),
        UniqueConstraint("period_id", name="uq_weekly_diaries_period"),
        Index("ix_weekly_diaries_internship_id", "internship_id"),
        Index("ix_weekly_diaries_student_id", "student_id"),
        Index("ix_weekly_diaries_status", "status"),
        Index("ix_weekly_diaries_reviewed_by", "reviewed_by"),
    )

    diary_id = Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    student_id = Column(
        Integer, ForeignKey("students.id", name="weekly_diaries_student_id_fkey"), nullable=False)
    internship_id = Column(
        UUID(as_uuid=True),
        ForeignKey("internships.internship_id", name="weekly_diaries_internship_id_fkey"), nullable=False)
    period_id = Column(
        UUID(as_uuid=True),
        ForeignKey("weekly_periods.period_id", name="weekly_diaries_period_id_fkey"), nullable=False)
    work_content = Column(Text, nullable=False, default="", server_default="")
    problems = Column(Text, nullable=True)
    status = Column(String(20), nullable=False, default="draft", server_default="draft")
    # Set by the first send and never moved: lateness is judged by it (R39).
    submitted_at = Column(DateTime(timezone=True), nullable=True)
    review_note = Column(Text, nullable=True)
    reviewed_by = Column(
        UUID(as_uuid=True),
        ForeignKey("advisors.advisor_id", name="weekly_diaries_reviewed_by_fkey", ondelete="SET NULL"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())

    student = relationship("Student")
    internship = relationship("Internship")
    period = relationship("WeeklyPeriod")
    reviewer = relationship("Advisor", foreign_keys=[reviewed_by])
