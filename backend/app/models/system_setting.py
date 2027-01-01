from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class SystemSetting(Base):
    """Singleton row of admin-managed settings.

    Values are stored and audited only. They are intentionally not wired into
    the authentication/OTP runtime yet: changing live policy requires a
    separate reviewed change (see the B5 report).
    """

    __tablename__ = "system_settings"
    __table_args__ = (
        CheckConstraint("id = 1", name="ck_system_settings_singleton"),
        CheckConstraint(
            "otp_ttl_seconds BETWEEN 30 AND 3600",
            name="ck_system_settings_otp_ttl",
        ),
        CheckConstraint(
            "max_upload_size_mb BETWEEN 1 AND 1024",
            name="ck_system_settings_upload_size",
        ),
        CheckConstraint(
            "max_exam_upload_size_mb BETWEEN 1 AND 1024",
            name="ck_system_settings_exam_upload_size",
        ),
        CheckConstraint(
            "otp_max_attempts BETWEEN 1 AND 20",
            name="ck_system_settings_otp_max_attempts",
        ),
        CheckConstraint(
            "otp_lock_seconds BETWEEN 60 AND 86400",
            name="ck_system_settings_otp_lock_seconds",
        ),
        CheckConstraint(
            "otp_resend_seconds BETWEEN 0 AND 3600",
            name="ck_system_settings_otp_resend_seconds",
        ),
    )

    id = Column(Integer, primary_key=True, default=1)
    maintenance_mode = Column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("false"),
    )
    otp_ttl_seconds = Column(
        Integer,
        nullable=False,
        default=300,
        server_default="300",
    )
    max_upload_size_mb = Column(
        Integer,
        nullable=False,
        default=10,
        server_default="10",
    )
    # Exam presentations and reports are larger than other uploads (R12).
    max_exam_upload_size_mb = Column(
        Integer,
        nullable=False,
        default=25,
        server_default="25",
    )
    otp_max_attempts = Column(
        Integer,
        nullable=False,
        default=5,
        server_default="5",
    )
    otp_lock_seconds = Column(
        Integer,
        nullable=False,
        default=600,
        server_default="600",
    )
    otp_resend_seconds = Column(
        Integer,
        nullable=False,
        default=30,
        server_default="30",
    )
    updated_by = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "users.user_id",
            name="system_settings_updated_by_fkey",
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

    updater = relationship("User", foreign_keys=[updated_by])
