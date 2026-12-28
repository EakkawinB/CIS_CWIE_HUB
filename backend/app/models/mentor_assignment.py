from sqlalchemy import CheckConstraint, Column, DateTime, ForeignKey, Index, String, Text, func, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class MentorAssignment(Base):
    """The one mentor of a placement; what a mentor may see hangs off this (R10, R12)."""

    __tablename__ = "mentor_assignments"
    __table_args__ = (
        CheckConstraint("status IN ('active', 'ended')", name="ck_mentor_assignments_status"),
        CheckConstraint(
            "(status = 'active' AND ended_at IS NULL AND ended_by_staff_id IS NULL AND end_reason IS NULL) OR "
            "(status = 'ended' AND ended_at IS NOT NULL AND ended_by_staff_id IS NOT NULL "
            "AND end_reason IS NOT NULL)",
            name="ck_mentor_assignments_ended",
        ),
        Index(
            "uq_mentor_assignments_active_internship", "internship_id", unique=True,
            postgresql_where=text("status = 'active'"), sqlite_where=text("status = 'active'"),
        ),
        Index("ix_mentor_assignments_internship_id", "internship_id"),
        Index("ix_mentor_assignments_mentor_id", "mentor_id"),
        Index("ix_mentor_assignments_invitation_id", "invitation_id"),
        Index("ix_mentor_assignments_ended_by_staff_id", "ended_by_staff_id"),
    )

    assignment_id = Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    internship_id = Column(
        UUID(as_uuid=True),
        ForeignKey("internships.internship_id", name="mentor_assignments_internship_id_fkey"),
        nullable=False,
    )
    mentor_id = Column(
        UUID(as_uuid=True),
        ForeignKey("mentors.mentor_id", name="mentor_assignments_mentor_id_fkey"),
        nullable=False,
    )
    invitation_id = Column(
        UUID(as_uuid=True),
        ForeignKey("mentor_invitations.invitation_id", name="mentor_assignments_invitation_id_fkey"),
    )
    assigned_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    status = Column(String(10), nullable=False, default="active", server_default="active")
    ended_at = Column(DateTime(timezone=True))
    ended_by_staff_id = Column(
        UUID(as_uuid=True),
        ForeignKey("staffs.staff_id", name="mentor_assignments_ended_by_staff_id_fkey"),
    )
    end_reason = Column(Text)

    internship = relationship("Internship")
    mentor = relationship("Mentor")
