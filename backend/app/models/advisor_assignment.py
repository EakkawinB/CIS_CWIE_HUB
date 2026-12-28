from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    PrimaryKeyConstraint,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class AdvisorStudentAssignment(Base):
    """Who advises a student. Changing the advisor ends the row and adds one (R12)."""

    __tablename__ = "advisor_student_assignments"
    __table_args__ = (
        PrimaryKeyConstraint(
            "assignment_id",
            name="advisor_student_assignments_pkey",
        ),
        CheckConstraint("status IN ('active', 'ended')", name="ck_advisor_student_assignments_status"),
        CheckConstraint(
            "(status = 'active' AND ended_at IS NULL AND ended_by_staff_id IS NULL AND end_reason IS NULL) OR "
            "(status = 'ended' AND ended_at IS NOT NULL AND ended_by_staff_id IS NOT NULL "
            "AND end_reason IS NOT NULL)",
            name="ck_advisor_student_assignments_ended",
        ),
        Index(
            "uq_advisor_student_assignments_active_student", "student_id", unique=True,
            postgresql_where=text("status = 'active'"), sqlite_where=text("status = 'active'"),
        ),
        Index("ix_advisor_student_assignments_student_id", "student_id"),
        Index("ix_advisor_student_assignments_ended_by_staff_id", "ended_by_staff_id"),
        Index(
            "ix_advisor_student_assignments_advisor_id",
            "advisor_id",
        ),
    )
    extend_existing = True

    assignment_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    student_id = Column(
        Integer,
        ForeignKey(
            "students.id",
            name="advisor_student_assignments_student_id_fkey",
        ),
        nullable=False,
    )
    advisor_id = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "advisors.advisor_id",
            name="advisor_student_assignments_advisor_id_fkey",
        ),
        nullable=False,
    )
    assigned_by_staff_id = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "staffs.staff_id",
            name="advisor_student_assignments_assigned_by_staff_id_fkey",
        ),
        nullable=True,
    )
    assigned_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    status = Column(String(10), nullable=False, default="active", server_default="active")
    ended_at = Column(DateTime(timezone=True))
    ended_by_staff_id = Column(
        UUID(as_uuid=True),
        ForeignKey("staffs.staff_id", name="advisor_student_assignments_ended_by_staff_id_fkey"),
    )
    end_reason = Column(Text)

    student = relationship(
        "Student",
        back_populates="advisor_assignments",
        foreign_keys=[student_id],
    )
    advisor = relationship(
        "Advisor",
        back_populates="advisor_student_assignments",
    )
    assigned_by_staff = relationship("Staff", foreign_keys=[assigned_by_staff_id])
