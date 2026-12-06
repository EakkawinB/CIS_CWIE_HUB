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
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from app.database import Base


class Evaluation(Base):
    """Mentor evaluation of a student's internship, one per period."""

    __tablename__ = "evaluations"
    __table_args__ = (
        CheckConstraint(
            "total_score >= 0 AND total_score <= 100",
            name="ck_evaluations_total_score",
        ),
        UniqueConstraint(
            "internship_id",
            "period",
            name="uq_evaluations_internship_period",
        ),
        Index("ix_evaluations_mentor_id", "mentor_id"),
        Index("ix_evaluations_student_id", "student_id"),
    )

    evaluation_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    student_id = Column(
        Integer,
        ForeignKey(
            "students.id",
            name="evaluations_student_id_fkey",
        ),
        nullable=False,
    )
    internship_id = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "internships.internship_id",
            name="evaluations_internship_id_fkey",
        ),
        nullable=False,
    )
    mentor_id = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "mentors.mentor_id",
            name="evaluations_mentor_id_fkey",
        ),
        nullable=False,
    )
    period = Column(String(20), nullable=False)
    criteria_scores = Column(JSONB, nullable=False)
    total_score = Column(Numeric(5, 2), nullable=False)
    comments = Column(Text, nullable=True)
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
    mentor = relationship("Mentor")
