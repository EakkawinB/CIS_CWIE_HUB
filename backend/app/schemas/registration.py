from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


RegistrationStatus = Literal["pending", "approved", "rejected"]


class RegistrationCreatedResponse(BaseModel):
    request_id: UUID
    status: RegistrationStatus


class RegistrationRequestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    request_id: UUID
    student_code: str
    student_row_id: int | None = None
    full_name: str
    email: str
    declared_gpax: float | None = None
    recorded_gpax: float | None = None
    transcript_url: str | None = None
    status: RegistrationStatus
    review_note: str | None = None
    reviewed_by: UUID | None = None
    reviewed_at: datetime | None = None
    user_id: UUID | None = None
    created_at: datetime
    updated_at: datetime


class RegistrationRejectRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    note: str | None = Field(default=None, max_length=2000)
