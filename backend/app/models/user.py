import uuid
from datetime import datetime

from sqlalchemy import Column, String, DateTime, Boolean
from sqlalchemy.dialects.postgresql import UUID

from app.database import Base


class User(Base):
    __tablename__ = "users"

    user_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        index=True
    )

    email = Column(
        String(255),
        unique=True,
        nullable=False,
        index=True
    )

    role = Column(
        String(50),
        nullable=False
    )

    is_active = Column(
        Boolean,
        default=True,
        nullable=False
    )

    # Optional contact number (R22 point 12, revision a4c8e1d7f205). Who may
    # see it is enforced in the service layer, not here.
    phone = Column(
        String(50),
        nullable=True,
    )

    # ICIT SSO person key, stored after the first SSO login and used to match
    # the account afterwards (R11, revision d3f9a2b6c814).
    sso_person_key = Column(
        String(128),
        unique=True,
        nullable=True,
    )

    # Live DB has users.status VARCHAR(20) NOT NULL (values: active, pending).
    # B3 will expose suspend/activate on top of this column. Client default is
    # needed because the live column has no server default.
    status = Column(
        String(20),
        nullable=False,
        default="active",
    )

    created_at = Column(
        DateTime,
        default=datetime.utcnow
    )