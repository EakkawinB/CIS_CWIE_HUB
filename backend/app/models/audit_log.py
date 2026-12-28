from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    String,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from app.database import Base


class AuditLog(Base):
    """Append-only audit trail for important actions.

    ``details`` must never contain credentials, OTP values, tokens, or other
    secrets; the writer sanitizes sensitive keys before inserting.
    """

    __tablename__ = "audit_logs"
    __table_args__ = (
        CheckConstraint(
            "status IN ('success', 'failure')",
            name="ck_audit_logs_status",
        ),
        Index("ix_audit_logs_created_at", "created_at"),
        Index("ix_audit_logs_actor_user_id", "actor_user_id"),
        Index("ix_audit_logs_action_code", "action_code"),
        Index(
            "ix_audit_logs_target",
            "target_type",
            "target_id",
        ),
    )

    audit_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    actor_user_id = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "users.user_id",
            name="audit_logs_actor_user_id_fkey",
            ondelete="SET NULL",
        ),
        nullable=True,
    )
    actor_role = Column(String(20), nullable=True)
    action_code = Column(String(80), nullable=False)
    target_type = Column(String(50), nullable=True)
    target_id = Column(String(100), nullable=True)
    ip = Column(String(45), nullable=True)
    status = Column(
        String(20),
        nullable=False,
        default="success",
        server_default="success",
    )
    details = Column(JSONB, nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    actor = relationship("User")
