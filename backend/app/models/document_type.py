import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, CheckConstraint, Column, DateTime, Index, String, Text, func, text
from sqlalchemy.dialects.postgresql import UUID

from app.database import Base


class DocumentType(Base):
    """A document department staff ask students for, one list for every year (R12, R38)."""

    __tablename__ = "document_types"
    __table_args__ = (
        CheckConstraint("kind IN ('upload', 'template')", name="ck_document_types_kind"),
        # A template is something to download, never something to hand in.
        CheckConstraint("NOT (kind = 'template' AND is_required)", name="ck_document_types_template_optional"),
        CheckConstraint("(template_path IS NULL) = (template_name IS NULL)", name="ck_document_types_template_pair"),
    )

    document_type_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4,
                              server_default=text("gen_random_uuid()"))
    name = Column(String(150), nullable=False)
    description = Column(Text)
    kind = Column(String(10), nullable=False, default="upload", server_default="upload")
    is_required = Column(Boolean, nullable=False, default=False, server_default=text("false"))
    is_active = Column(Boolean, nullable=False, default=True, server_default=text("true"))
    template_path = Column(String(500))
    template_name = Column(String(255))
    created_at = Column(DateTime(timezone=True), nullable=False,
                        default=lambda: datetime.now(timezone.utc), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc),
                        onupdate=lambda: datetime.now(timezone.utc), server_default=func.now())


Index("uq_document_types_name", func.lower(DocumentType.name), unique=True)
