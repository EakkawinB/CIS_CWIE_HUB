from sqlalchemy import CheckConstraint, Column, DateTime, ForeignKey, Index, String, UniqueConstraint, func, text
from sqlalchemy.dialects.postgresql import UUID

from app.database import Base


OPEN_INVITATION_STATUSES = ("pending_review", "sent")


class MentorInvitation(Base):
    """A student's request to have someone invited as their mentor (R5).

    Only the SHA-256 of the emailed token is stored. A ``sent`` row past
    ``expires_at`` is expired; there is no job that rewrites its status.
    """

    __tablename__ = "mentor_invitations"
    __table_args__ = (
        UniqueConstraint("token_hash", name="uq_mentor_invitations_token_hash"),
        CheckConstraint(
            "status IN ('pending_review', 'sent', 'accepted', 'expired', 'cancelled')",
            name="ck_mentor_invitations_status",
        ),
        CheckConstraint(
            "status <> 'sent' OR (token_hash IS NOT NULL AND sent_at IS NOT NULL AND expires_at IS NOT NULL)",
            name="ck_mentor_invitations_sent",
        ),
        CheckConstraint("status <> 'accepted' OR accepted_at IS NOT NULL", name="ck_mentor_invitations_accepted"),
        Index(
            "uq_mentor_invitations_open_internship", "internship_id", unique=True,
            postgresql_where=text("status IN ('pending_review', 'sent')"),
            sqlite_where=text("status IN ('pending_review', 'sent')"),
        ),
        Index("ix_mentor_invitations_internship_id", "internship_id"),
        Index("ix_mentor_invitations_submitted_by", "submitted_by"),
        Index("ix_mentor_invitations_invited_by", "invited_by"),
        Index("ix_mentor_invitations_status", "status"),
    )

    invitation_id = Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    internship_id = Column(
        UUID(as_uuid=True),
        ForeignKey("internships.internship_id", name="mentor_invitations_internship_id_fkey"),
        nullable=False,
    )
    submitted_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", name="mentor_invitations_submitted_by_fkey"),
        nullable=False,
    )
    invited_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", name="mentor_invitations_invited_by_fkey"),
    )
    email = Column(String(255), nullable=False)
    first_name = Column(String(100), nullable=False)
    last_name = Column(String(100), nullable=False)
    job_title = Column(String(150), nullable=False)
    token_hash = Column(String(64))
    status = Column(String(20), nullable=False, default="pending_review", server_default="pending_review")
    expires_at = Column(DateTime(timezone=True))
    sent_at = Column(DateTime(timezone=True))
    accepted_at = Column(DateTime(timezone=True))
    resend_requested_at = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
