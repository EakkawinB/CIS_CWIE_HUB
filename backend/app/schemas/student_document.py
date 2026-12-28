from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]
Reason = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
Description = Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)]
Kind = Literal["upload", "template"]


class DocumentTypeCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name
    description: Description | None = None
    kind: Kind = "upload"
    is_required: bool = False


class DocumentTypeUpdate(BaseModel):
    # The kind stays: files already handed in would lose their meaning.
    model_config = ConfigDict(extra="forbid")

    name: Name | None = None
    description: Description | None = None
    is_required: bool | None = None
    is_active: bool | None = None


class DocumentTypeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    document_type_id: UUID
    name: str
    description: str | None
    kind: Kind
    is_required: bool
    is_active: bool
    template_name: str | None


class StudentDocumentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    document_id: UUID
    status: Literal["submitted", "approved", "rejected"]
    uploaded_at: datetime
    review_comment: str | None
    reviewed_at: datetime | None


class MyDocumentItem(BaseModel):
    document_type_id: UUID
    name: str
    description: str | None
    kind: Kind
    is_required: bool
    template_name: str | None
    document: StudentDocumentResponse | None


class MyDocuments(BaseModel):
    items: list[MyDocumentItem]
    missing_required: int = Field(ge=0)


class StaffDocumentResponse(StudentDocumentResponse):
    student_code: str
    student_name: str
    type_name: str
    # An approval can be taken back only while the student has no placement (R38).
    can_undo: bool


class ApproveDocument(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # The file the reviewer looked at: a newer upload must not be decided unseen.
    uploaded_at: datetime


class RejectDocument(ApproveDocument):
    reason: Reason


class DocumentLink(BaseModel):
    download_url: str
