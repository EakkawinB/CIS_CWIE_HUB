from sqlalchemy import (
    CheckConstraint,
    Column,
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
    """One week's hours and the signed file, confirmed by the mentor (R4)."""

    __tablename__ = "timesheets"
    __table_args__ = (
        CheckConstraint("status IN ('draft', 'submitted', 'approved', 'revision_requested')",
                        name="ck_timesheets_status"),
        CheckConstraint("reported_hours >= 0 AND reported_hours <= 168", name="ck_timesheets_reported_hours"),
        CheckConstraint("approved_hours >= 0 AND approved_hours <= 168", name="ck_timesheets_approved_hours"),
        CheckConstraint("status = 'draft' OR (submitted_at IS NOT NULL AND reported_hours IS NOT NULL)",
                        name="ck_timesheets_sent"),
        CheckConstraint("status <> 'approved' OR approved_hours IS NOT NULL", name="ck_timesheets_confirmed"),
        UniqueConstraint("period_id", name="uq_timesheets_period"),
        Index("ix_timesheets_internship_id", "internship_id"),
        Index("ix_timesheets_student_id", "student_id"),
        Index("ix_timesheets_status", "status"),
        Index("ix_timesheets_reviewed_by", "reviewed_by"),
    )

    timesheet_id = Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    student_id = Column(
        Integer, ForeignKey("students.id", name="timesheets_student_id_fkey"), nullable=False)
    internship_id = Column(
        UUID(as_uuid=True),
        ForeignKey("internships.internship_id", name="timesheets_internship_id_fkey"), nullable=False)
    period_id = Column(
        UUID(as_uuid=True),
        ForeignKey("weekly_periods.period_id", name="timesheets_period_id_fkey"), nullable=False)
    file_path = Column(String(500), nullable=False)
    reported_hours = Column(Numeric(5, 2), nullable=True)
    approved_hours = Column(Numeric(5, 2), nullable=True)
    status = Column(String(20), nullable=False, default="draft", server_default="draft")
    # Set by the first send and never moved: lateness is judged by it (R39).
    submitted_at = Column(DateTime(timezone=True), nullable=True)
    review_note = Column(Text, nullable=True)
    reviewed_by = Column(
        UUID(as_uuid=True),
        ForeignKey("mentors.mentor_id", name="timesheets_reviewed_by_fkey", ondelete="SET NULL"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())

    student = relationship("Student")
    internship = relationship("Internship")
    period = relationship("WeeklyPeriod")
    reviewer = relationship("Mentor", foreign_keys=[reviewed_by])
