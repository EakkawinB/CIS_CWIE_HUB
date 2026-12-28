from sqlalchemy import (
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class CoopVisit(Base):
    """Cooperative-education supervision visit.

    ``visitor_id`` is polymorphic (staffs.staff_id or advisors.advisor_id),
    so it intentionally has no single FK; the service validates it against the
    declared ``visitor_role``.
    """

    __tablename__ = "coop_visits"
    __table_args__ = (
        CheckConstraint(
            "visitor_role IN ('staff', 'advisor')",
            name="ck_coop_visits_visitor_role",
        ),
        CheckConstraint(
            "status IN ('scheduled', 'completed', 'cancelled')",
            name="ck_coop_visits_status",
        ),
        Index("ix_coop_visits_internship_id", "internship_id"),
        Index("ix_coop_visits_student_id", "student_id"),
        Index("ix_coop_visits_visitor", "visitor_role", "visitor_id"),
        Index("ix_coop_visits_visit_date", "visit_date"),
        Index("ix_coop_visits_status", "status"),
    )

    visit_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    internship_id = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "internships.internship_id",
            name="coop_visits_internship_id_fkey",
        ),
        nullable=False,
    )
    student_id = Column(
        Integer,
        ForeignKey(
            "students.id",
            name="coop_visits_student_id_fkey",
        ),
        nullable=False,
    )
    visitor_role = Column(String(20), nullable=False)
    visitor_id = Column(UUID(as_uuid=True), nullable=False)
    visit_date = Column(Date, nullable=False)
    summary = Column(Text, nullable=True)
    recommendation = Column(Text, nullable=True)
    status = Column(
        String(20),
        nullable=False,
        default="scheduled",
        server_default="scheduled",
    )
    created_by_staff_id = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "staffs.staff_id",
            name="coop_visits_created_by_staff_id_fkey",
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

    student = relationship("Student")
    internship = relationship("Internship")
    created_by_staff = relationship("Staff", foreign_keys=[created_by_staff_id])
