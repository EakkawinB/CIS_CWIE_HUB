from sqlalchemy import (
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID

from app.database import Base


class CwieSetting(Base):
    """Staff-managed values, one row per academic year.

    A NULL threshold means that rule has not been set yet.
    """

    __tablename__ = "cwie_settings"
    __table_args__ = (
        CheckConstraint("min_gpax BETWEEN 0 AND 4", name="ck_cwie_settings_min_gpax"),
        CheckConstraint(
            "min_earned_credits >= 0",
            name="ck_cwie_settings_min_earned_credits",
        ),
        CheckConstraint(
            "max_earned_credits >= 0",
            name="ck_cwie_settings_max_earned_credits",
        ),
        CheckConstraint(
            "max_concurrent_applications >= 1",
            name="ck_cwie_settings_max_concurrent_applications",
        ),
        CheckConstraint(
            "diary_deadline_days >= 0",
            name="ck_cwie_settings_diary_deadline_days",
        ),
        CheckConstraint(
            "min_total_hours >= 0",
            name="ck_cwie_settings_min_total_hours",
        ),
        CheckConstraint(
            "advisor_student_quota >= 1",
            name="ck_cwie_settings_advisor_student_quota",
        ),
        CheckConstraint(
            "registration_opens_at < registration_closes_at",
            name="ck_cwie_settings_registration_window",
        ),
        CheckConstraint(
            "(visit_round1_starts_on IS NULL AND visit_round1_ends_on IS NULL) OR "
            "(visit_round1_starts_on IS NOT NULL AND visit_round1_ends_on IS NOT NULL "
            "AND visit_round1_ends_on >= visit_round1_starts_on)",
            name="ck_cwie_settings_visit_round1",
        ),
        CheckConstraint(
            "(visit_round2_starts_on IS NULL AND visit_round2_ends_on IS NULL) OR "
            "(visit_round2_starts_on IS NOT NULL AND visit_round2_ends_on IS NOT NULL "
            "AND visit_round2_ends_on >= visit_round2_starts_on)",
            name="ck_cwie_settings_visit_round2",
        ),
        CheckConstraint(
            "evaluation_closes_at > evaluation_opens_at",
            name="ck_cwie_settings_evaluation_window",
        ),
        CheckConstraint(
            "exam_document_deadline_days >= 0",
            name="ck_cwie_settings_exam_document_deadline_days",
        ),
        UniqueConstraint(
            "academic_year_id",
            name="uq_cwie_settings_academic_year_id",
        ),
        Index("ix_cwie_settings_updated_by", "updated_by"),
    )

    cwie_setting_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    academic_year_id = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "academic_years.year_id",
            name="cwie_settings_academic_year_id_fkey",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )
    min_gpax = Column(Numeric(3, 2), nullable=True)
    min_earned_credits = Column(Integer, nullable=True)
    max_earned_credits = Column(Integer, nullable=True)
    # Open applications a student may hold at once (R7); NULL means no limit.
    max_concurrent_applications = Column(Integer, nullable=True)
    # A week's work is due this many days after its Sunday; 0 is that Sunday itself (R39).
    diary_deadline_days = Column(Integer, nullable=False, default=0, server_default="0")
    # Empty until staff set it (R10).
    min_total_hours = Column(Integer, nullable=True)
    # Students per advisor before Staff are warned (R8, R32); NULL means no warning.
    advisor_student_quota = Column(Integer, nullable=True)
    # When each visit round should happen; outside it the advisor gives a reason (R40). Empty = no warning.
    visit_round1_starts_on = Column(Date, nullable=True)
    visit_round1_ends_on = Column(Date, nullable=True)
    visit_round2_starts_on = Column(Date, nullable=True)
    visit_round2_ends_on = Column(Date, nullable=True)
    # Exam files close this many days before the exam; NULL means when the slot starts (R12, Q3).
    exam_document_deadline_days = Column(Integer, nullable=True)
    # Mentor and advisor evaluate between these; NULL means closed (R12, Q34).
    evaluation_opens_at = Column(DateTime(timezone=True), nullable=True)
    evaluation_closes_at = Column(DateTime(timezone=True), nullable=True)
    # NULL means registration is closed (R3).
    registration_opens_at = Column(DateTime(timezone=True), nullable=True)
    registration_closes_at = Column(DateTime(timezone=True), nullable=True)
    updated_by = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "users.user_id",
            name="cwie_settings_updated_by_fkey",
            ondelete="SET NULL",
        ),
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
