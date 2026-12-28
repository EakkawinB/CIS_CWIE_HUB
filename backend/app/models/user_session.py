from sqlalchemy import CheckConstraint, Column, DateTime, ForeignKey, Index, String, UniqueConstraint, func, text
from sqlalchemy.dialects.postgresql import UUID

from app.database import Base


class UserSession(Base):
    """Login history: one row per issued token (R17, R23).

    ``token_id`` is the JWT ``jti``. A role switch revokes the old row and
    inserts a new one that keeps the original ``expires_at``. Redis is the
    fast revoke check; this table is the record. Rows older than the
    retention period (1 year, R22) are deleted by a scheduled job.
    """

    __tablename__ = "user_sessions"
    __table_args__ = (
        UniqueConstraint("token_id", name="uq_user_sessions_token_id"),
        CheckConstraint(
            "login_method IN ('sso', 'otp', 'dev', 'invitation')",
            name="ck_user_sessions_login_method",
        ),
        CheckConstraint(
            "active_role IN ('student', 'advisor', 'mentor', 'staff', 'admin')",
            name="ck_user_sessions_active_role",
        ),
        CheckConstraint(
            "expires_at > created_at",
            name="ck_user_sessions_expiry",
        ),
        Index("ix_user_sessions_user_created", "user_id", "created_at"),
        Index("ix_user_sessions_created_at", "created_at"),
    )

    session_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="CASCADE"),
        nullable=False,
    )
    token_id = Column(String(64), nullable=False)
    login_method = Column(String(10), nullable=False)
    active_role = Column(String(20), nullable=False)
    ip = Column(String(45), nullable=True)
    user_agent = Column(String(512), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    expires_at = Column(DateTime(timezone=True), nullable=False)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
