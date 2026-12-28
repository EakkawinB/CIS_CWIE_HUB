import uuid

from sqlalchemy import CheckConstraint, Column, Date, DateTime, ForeignKey, Integer, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID

from app.database import Base


class WeeklyPeriod(Base):
    """One Monday-to-Sunday week of a placement, cut to its real dates (R10)."""

    __tablename__ = "weekly_periods"
    __table_args__ = (
        UniqueConstraint("internship_id", "week_no", name="uq_weekly_periods_internship_week"),
        CheckConstraint("week_no >= 1", name="ck_weekly_periods_week_no"),
        CheckConstraint("end_date >= start_date", name="ck_weekly_periods_date_range"),
    )

    period_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    internship_id = Column(
        UUID(as_uuid=True),
        ForeignKey("internships.internship_id", name="weekly_periods_internship_id_fkey"),
        nullable=False,
    )
    week_no = Column(Integer, nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    student_deadline_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
