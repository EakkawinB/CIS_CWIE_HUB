from datetime import datetime
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    Index,
    String,
    Text,
    text,
)

from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

import uuid

from app.database import Base


class Company(Base):

    __tablename__ = "companies"
    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'paused', 'blocked')",
            name="ck_companies_status",
        ),
        Index("ix_companies_status", "status"),
        Index(
            "ix_companies_show_on_landing",
            "show_on_landing",
            postgresql_where=text("show_on_landing"),
        ),
    )

    company_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )

    company_name = Column(
        String,
        nullable=False
    )

    email = Column(
        String
    )

    phone = Column(
        String
    )

    address = Column(
        String
    )

    province = Column(String)
    website = Column(String)
    industry = Column(String)
    description = Column(Text)
    logo_url = Column(String)
    is_active = Column(Boolean, default=True, nullable=False)

    # Business state. is_active stays the soft-delete flag.
    status = Column(
        String(20),
        nullable=False,
        default="active",
        server_default="active",
    )

    status_reason = Column(Text)

    show_on_landing = Column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("false"),
    )
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    students = relationship(
        "Student",
        back_populates="company"
    )
    positions = relationship(
        "Position",
        back_populates="company"
    )