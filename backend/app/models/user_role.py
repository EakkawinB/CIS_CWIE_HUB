from sqlalchemy import CheckConstraint, Column, DateTime, ForeignKey, Index, String, UniqueConstraint, func, text
from sqlalchemy.dialects.postgresql import UUID

from app.database import Base


class UserRole(Base):
    """One role held by one account (R6, R12, R23).

    Advisor / staff / admin may be combined; a student or a mentor holds
    exactly one role. The database enforces that with a deferred constraint
    trigger (revision d3f9a2b6c814); the service layer checks it first.
    ``users.role`` stays for now as the person's primary role (expand phase).
    """

    __tablename__ = "user_roles"
    __table_args__ = (
        CheckConstraint(
            "role IN ('student', 'advisor', 'mentor', 'staff', 'admin')",
            name="ck_user_roles_role",
        ),
        UniqueConstraint("user_id", "role", name="uq_user_roles_user_role"),
        Index("ix_user_roles_role", "role"),
    )

    user_role_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="CASCADE"),
        nullable=False,
    )
    role = Column(String(20), nullable=False)
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
