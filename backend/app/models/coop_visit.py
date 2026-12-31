from sqlalchemy import (
    CheckConstraint,
    Column,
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
    """One supervision visit: a placement's round 1 or 2 (R10, R40).

    Who may act is the student's active advisor assignment, not a column here.
    ``submitted_at`` stays when staff reopen a report: the visit has happened.
    """

    __tablename__ = "coop_visits"
    __table_args__ = (
        CheckConstraint("status IN ('scheduled', 'completed', 'cancelled')", name="ck_coop_visits_status"),
        CheckConstraint("round_no IN (1, 2)", name="ck_coop_visits_round"),
        CheckConstraint(
            "status <> 'completed' OR (submitted_at IS NOT NULL AND findings IS NOT NULL "
            "AND student_progress IS NOT NULL)",
            name="ck_coop_visits_completed",
        ),
        CheckConstraint("status <> 'cancelled' OR cancel_reason IS NOT NULL", name="ck_coop_visits_cancelled"),
        Index("ix_coop_visits_internship_id", "internship_id"),
        Index("ix_coop_visits_status", "status"),
        Index("ix_coop_visits_report_author_id", "report_author_id"),
        # A round is scheduled once; a cancelled appointment frees it.
        Index("uq_coop_visits_round", "internship_id", "round_no", unique=True,
              postgresql_where=text("status <> 'cancelled'"), sqlite_where=text("status <> 'cancelled'")),
    )

    visit_id = Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    internship_id = Column(
        UUID(as_uuid=True),
        ForeignKey("internships.internship_id", name="coop_visits_internship_id_fkey"),
        nullable=False,
    )
    round_no = Column(Integer, nullable=False)
    status = Column(String(20), nullable=False, default="scheduled", server_default="scheduled")
    visit_at = Column(DateTime(timezone=True), nullable=False)
    # A place or an online link.
    location = Column(String(500), nullable=False)
    outside_window_reason = Column(Text)
    acknowledged_at = Column(DateTime(timezone=True))
    reschedule_reason = Column(Text)
    reschedule_requested_at = Column(DateTime(timezone=True))
    reschedule_answered_at = Column(DateTime(timezone=True))
    cancel_reason = Column(Text)
    findings = Column(Text)
    mentor_notes = Column(Text)
    student_progress = Column(Text)
    submitted_at = Column(DateTime(timezone=True))
    # The advisor who sent the report first: the name shown on it.
    report_author_id = Column(
        UUID(as_uuid=True),
        ForeignKey("advisors.advisor_id", name="coop_visits_report_author_id_fkey", ondelete="SET NULL"),
    )
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())

    internship = relationship("Internship")
    report_author = relationship("Advisor")
    files = relationship("CoopVisitFile", order_by="CoopVisitFile.uploaded_at", cascade="all, delete-orphan",
                         passive_deletes=True)


class CoopVisitFile(Base):
    """An attachment of a visit report, in the private bucket."""

    __tablename__ = "coop_visit_files"
    __table_args__ = (Index("ix_coop_visit_files_visit_id", "visit_id"),)

    file_id = Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    visit_id = Column(
        UUID(as_uuid=True),
        ForeignKey("coop_visits.visit_id", name="coop_visit_files_visit_id_fkey", ondelete="CASCADE"),
        nullable=False,
    )
    file_path = Column(String(500), nullable=False)
    file_name = Column(String(255), nullable=False)
    uploaded_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
