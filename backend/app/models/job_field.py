import uuid

from sqlalchemy import Boolean, Column, DateTime, Index, String, func, text
from sqlalchemy.dialects.postgresql import UUID

from app.database import Base


class JobField(Base):
    """The list of job fields Department staff manage (R7)."""

    __tablename__ = "job_fields"

    job_field_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String(100), nullable=False)
    is_active = Column(Boolean, nullable=False, default=True, server_default=text("true"))
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())


Index("uq_job_fields_name", func.lower(JobField.name), unique=True)
