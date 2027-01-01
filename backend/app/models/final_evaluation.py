"""What mentors, advisors and exam committees score (R1, R12).

No total or percentage is stored: it is worked out from the scores and the
rubric, which cannot change once anyone has scored against it.
"""

from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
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


def _id():
    return Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))


def _ref(target: str, name: str, **options):
    return Column(UUID(as_uuid=True), ForeignKey(target, name=name, **options), nullable=False)


def _rules(table: str, unique: str, *columns: str):
    return (
        CheckConstraint("status IN ('draft', 'submitted')", name=f"ck_{table}_status"),
        CheckConstraint("status <> 'submitted' OR submitted_at IS NOT NULL", name=f"ck_{table}_submitted"),
        UniqueConstraint(*columns, name=unique),
        Index(f"ix_{table}_{columns[1]}", columns[1]),
    )


class _Evaluation:
    status = Column(String(10), nullable=False, default="draft", server_default="draft")
    submitted_at = Column(DateTime(timezone=True))
    reopened_at = Column(DateTime(timezone=True))  # staff asked for a correction
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())


class _Score:
    id = _id()
    score = Column(Numeric(8, 2), nullable=False)


def _score_rules(table: str, parent_column: str):
    return (
        CheckConstraint("score >= 0", name=f"ck_{table}_score"),
        UniqueConstraint(parent_column, "criterion_id", name=f"uq_{table}_criterion"),
        Index(f"ix_{table}_criterion_id", "criterion_id"),
    )


class MentorScore(_Score, Base):
    __tablename__ = "mentor_evaluation_criterion_scores"
    __table_args__ = _score_rules("mentor_evaluation_criterion_scores", "mentor_evaluation_id")

    mentor_evaluation_id = _ref(
        "mentor_final_evaluations.mentor_evaluation_id", "mentor_scores_evaluation_id_fkey", ondelete="CASCADE")
    criterion_id = _ref("evaluation_criteria.criterion_id", "mentor_scores_criterion_id_fkey")


class MentorFinalEvaluation(_Evaluation, Base):
    __tablename__ = "mentor_final_evaluations"
    __table_args__ = _rules("mentor_final_evaluations", "uq_mentor_final_evaluations_one",
                            "internship_id", "mentor_id")

    mentor_evaluation_id = _id()
    internship_id = _ref("internships.internship_id", "mentor_final_evaluations_internship_id_fkey")
    mentor_id = _ref("mentors.mentor_id", "mentor_final_evaluations_mentor_id_fkey")
    comment = Column(Text)
    scores = relationship(MentorScore, cascade="all, delete-orphan")


class AdvisorScore(_Score, Base):
    __tablename__ = "advisor_evaluation_criterion_scores"
    __table_args__ = _score_rules("advisor_evaluation_criterion_scores", "advisor_evaluation_id")

    advisor_evaluation_id = _ref(
        "advisor_final_evaluations.advisor_evaluation_id", "advisor_scores_evaluation_id_fkey", ondelete="CASCADE")
    criterion_id = _ref("evaluation_criteria.criterion_id", "advisor_scores_criterion_id_fkey")


class AdvisorFinalEvaluation(_Evaluation, Base):
    __tablename__ = "advisor_final_evaluations"
    __table_args__ = _rules("advisor_final_evaluations", "uq_advisor_final_evaluations_one",
                            "internship_id", "advisor_id")

    advisor_evaluation_id = _id()
    internship_id = _ref("internships.internship_id", "advisor_final_evaluations_internship_id_fkey")
    advisor_id = _ref("advisors.advisor_id", "advisor_final_evaluations_advisor_id_fkey")
    comment = Column(Text)
    scores = relationship(AdvisorScore, cascade="all, delete-orphan")


class CommitteeScore(_Score, Base):
    __tablename__ = "examination_committee_criterion_scores"
    __table_args__ = _score_rules("examination_committee_criterion_scores", "committee_evaluation_id")

    committee_evaluation_id = _ref(
        "examination_committee_evaluations.committee_evaluation_id", "committee_scores_evaluation_id_fkey",
        ondelete="CASCADE")
    criterion_id = _ref("evaluation_criteria.criterion_id", "committee_scores_criterion_id_fkey")


class CommitteeEvaluation(_Evaluation, Base):
    """One member's score for one student's slot. It stops counting when the member is removed."""

    __tablename__ = "examination_committee_evaluations"
    __table_args__ = _rules("examination_committee_evaluations", "uq_committee_evaluations_one",
                            "slot_id", "committee_id")

    committee_evaluation_id = _id()
    slot_id = _ref("exam_slots.slot_id", "committee_evaluations_slot_id_fkey")
    committee_id = _ref("exam_committees.committee_id", "committee_evaluations_committee_id_fkey")
    scores = relationship(CommitteeScore, cascade="all, delete-orphan")
