"""Grading scheme and rubrics of one academic year (R1)."""

from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


def _id():
    return Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))


def _stamp():
    return Column(DateTime(timezone=True), nullable=False, server_default=func.now())


class GradingScheme(Base):
    """Weights and the exam gate. Empty pass mark or rule: nobody's grade can be decided yet."""

    __tablename__ = "grading_schemes"
    __table_args__ = (
        CheckConstraint("mentor_weight >= 0 AND advisor_weight >= 0 AND mentor_weight + advisor_weight = 100",
                        name="ck_grading_schemes_weights"),
        CheckConstraint("exam_pass_mark BETWEEN 0 AND 100", name="ck_grading_schemes_pass_mark"),
        CheckConstraint("exam_pass_rule IN ('each_round', 'average_of_rounds', 'final_round_only')",
                        name="ck_grading_schemes_pass_rule"),
        UniqueConstraint("academic_year_id", name="uq_grading_schemes_academic_year"),
    )

    grading_scheme_id = _id()
    academic_year_id = Column(
        UUID(as_uuid=True),
        ForeignKey("academic_years.year_id", name="grading_schemes_academic_year_id_fkey"),
        nullable=False,
    )
    mentor_weight = Column(Numeric(5, 2), nullable=False)
    advisor_weight = Column(Numeric(5, 2), nullable=False)
    exam_pass_mark = Column(Numeric(5, 2))
    exam_pass_rule = Column(String(20))
    created_at = _stamp()
    updated_at = _stamp()

    thresholds = relationship("GradeThreshold", cascade="all, delete-orphan")


class GradeThreshold(Base):
    """The lowest total that earns a grade; below the lowest one is F."""

    __tablename__ = "grade_thresholds"
    __table_args__ = (
        CheckConstraint("min_score BETWEEN 0 AND 100", name="ck_grade_thresholds_min_score"),
        UniqueConstraint("grading_scheme_id", "grade", name="uq_grade_thresholds_scheme_grade"),
    )

    id = _id()
    grading_scheme_id = Column(
        UUID(as_uuid=True),
        ForeignKey("grading_schemes.grading_scheme_id", name="grade_thresholds_grading_scheme_id_fkey",
                   ondelete="CASCADE"),
        nullable=False,
    )
    grade = Column(String(5), nullable=False)
    min_score = Column(Numeric(5, 2), nullable=False)


class EvaluationCriterion(Base):
    """One line of a rubric: mentor's, advisor's, or one exam round's committee."""

    __tablename__ = "evaluation_criteria"
    __table_args__ = (
        CheckConstraint("evaluation_type IN ('mentor', 'advisor', 'committee')", name="ck_evaluation_criteria_type"),
        CheckConstraint("(evaluation_type = 'committee') = (examination_round_id IS NOT NULL)",
                        name="ck_evaluation_criteria_round"),
        CheckConstraint("max_score > 0", name="ck_evaluation_criteria_max_score"),
        Index("uq_evaluation_criteria_year_name", "academic_year_id", "evaluation_type", text("lower(name)"),
              unique=True, postgresql_where=text("examination_round_id IS NULL"),
              sqlite_where=text("examination_round_id IS NULL")),
        Index("uq_evaluation_criteria_round_name", "examination_round_id", text("lower(name)"), unique=True,
              postgresql_where=text("examination_round_id IS NOT NULL"),
              sqlite_where=text("examination_round_id IS NOT NULL")),
        Index("ix_evaluation_criteria_academic_year_id", "academic_year_id"),
        Index("ix_evaluation_criteria_examination_round_id", "examination_round_id"),
    )

    criterion_id = _id()
    academic_year_id = Column(
        UUID(as_uuid=True),
        ForeignKey("academic_years.year_id", name="evaluation_criteria_academic_year_id_fkey"),
        nullable=False,
    )
    evaluation_type = Column(String(10), nullable=False)
    examination_round_id = Column(
        UUID(as_uuid=True),
        ForeignKey("examination_rounds.round_id", name="evaluation_criteria_examination_round_id_fkey"),
    )
    name = Column(String(200), nullable=False)
    max_score = Column(Numeric(8, 2), nullable=False)
    sort_order = Column(Integer, nullable=False, default=0, server_default="0")
    created_at = _stamp()
    updated_at = _stamp()
