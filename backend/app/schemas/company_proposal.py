from datetime import date, datetime
from typing import Annotated
from urllib.parse import urlparse
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, StringConstraints, field_validator, model_validator


def _text(longest: int):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=longest)]


class ProposalFields(BaseModel):
    company_name: _text(200)
    address: _text(1000)
    province: _text(100)
    website: str | None = Field(default=None, max_length=300)
    position_name: _text(100)
    job_field_id: UUID | None = None
    job_description: _text(4000)
    contact_name: _text(200)
    contact_email: EmailStr = Field(max_length=255)
    contact_phone: _text(50)
    start_date: date
    end_date: date

    @field_validator("website")
    @classmethod
    def web_address(cls, value):
        value = (value or "").strip()
        if not value:
            return None
        # Staff open this link: a student must not be able to plant another scheme.
        parsed = urlparse(value)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise ValueError("The website must start with http:// or https://")
        return value

    @model_validator(mode="after")
    def dates_in_order(self):
        if self.end_date < self.start_date:
            raise ValueError("The end date cannot be before the start date")
        return self


class ProposalResponse(BaseModel):
    proposal_id: UUID
    company_name: str
    address: str
    province: str
    website: str | None
    position_name: str
    job_field_id: UUID | None
    job_field_name: str | None
    job_description: str
    contact_name: str
    contact_email: str
    contact_phone: str
    start_date: date
    end_date: date
    has_attachment: bool
    status: str
    review_note: str | None
    created_at: datetime
    reviewed_at: datetime | None


class StaffProposalResponse(ProposalResponse):
    student_code: str
    student_name: str


class ProposalApprove(BaseModel):
    # Set to link a company already in the catalogue; empty creates one.
    company_id: UUID | None = None
    job_field_id: UUID | None = None


class ProposalReject(BaseModel):
    reason: _text(500)


class AttachmentLink(BaseModel):
    url: str
