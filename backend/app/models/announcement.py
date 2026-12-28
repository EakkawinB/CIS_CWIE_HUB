from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class Announcement(Base):
    """Admin broadcast shown on role dashboards.

    Thai and English content are stored in explicit columns instead of a
    JSONB blob: the shape is fixed, non-empty checks and length limits apply
    in the database, and API validation stays simple. A translation service
    can be added later without changing this contract.
    """

    __tablename__ = "announcements"
    __table_args__ = (
        CheckConstraint(
            "priority IN ('normal', 'important', 'critical')",
            name="ck_announcements_priority",
        ),
        CheckConstraint(
            "target IN ('all', 'student', 'advisor', 'mentor', 'staff')",
            name="ck_announcements_target",
        ),
        CheckConstraint(
            "length(trim(title_th)) > 0",
            name="ck_announcements_title_th",
        ),
        CheckConstraint(
            "length(trim(title_en)) > 0",
            name="ck_announcements_title_en",
        ),
        CheckConstraint(
            "length(trim(body_th)) > 0",
            name="ck_announcements_body_th",
        ),
        CheckConstraint(
            "length(trim(body_en)) > 0",
            name="ck_announcements_body_en",
        ),
        Index(
            "ix_announcements_feed",
            "is_active",
            "target",
            "priority",
            "created_at",
        ),
        Index("ix_announcements_created_at", "created_at"),
        Index("ix_announcements_created_by", "created_by"),
    )

    announcement_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    title_th = Column(String(200), nullable=False)
    title_en = Column(String(200), nullable=False)
    body_th = Column(Text, nullable=False)
    body_en = Column(Text, nullable=False)
    priority = Column(
        String(20),
        nullable=False,
        default="normal",
        server_default="normal",
    )
    target = Column(
        String(20),
        nullable=False,
        default="all",
        server_default="all",
    )
    is_active = Column(
        Boolean,
        nullable=False,
        default=True,
        server_default=text("true"),
    )
    created_by = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "users.user_id",
            name="announcements_created_by_fkey",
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

    creator = relationship("User", foreign_keys=[created_by])
