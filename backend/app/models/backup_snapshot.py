from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    String,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class BackupSnapshot(Base):
    """Metadata for one logical backup produced by scripts/db_backup.py.

    The dump files stay on disk under ``backend/backups/`` (git-ignored); this
    row stores the generated names, size, status, and creator. Download APIs
    serve only the names stored here, never a caller-supplied path.
    """

    __tablename__ = "backup_snapshots"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'running', 'completed', 'failed')",
            name="ck_backup_snapshots_status",
        ),
        UniqueConstraint(
            "prefix",
            name="uq_backup_snapshots_prefix",
        ),
        Index("ix_backup_snapshots_status", "status"),
        Index("ix_backup_snapshots_created_at", "created_at"),
        Index("ix_backup_snapshots_created_by", "created_by"),
    )

    backup_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    prefix = Column(String(120), nullable=False)
    status = Column(
        String(20),
        nullable=False,
        default="pending",
        server_default="pending",
    )
    schema_filename = Column(String(255), nullable=True)
    data_filename = Column(String(255), nullable=True)
    manifest_filename = Column(String(255), nullable=True)
    size_bytes = Column(BigInteger, nullable=True)
    error_message = Column(String(500), nullable=True)
    created_by = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "users.user_id",
            name="backup_snapshots_created_by_fkey",
            ondelete="SET NULL",
        ),
        nullable=True,
    )
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    started_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    creator = relationship("User", foreign_keys=[created_by])
