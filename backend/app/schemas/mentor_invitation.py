from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


InvitationStatus = Literal["pending_review", "sent", "accepted", "expired", "cancelled"]


class MentorDetails(BaseModel):
    """What a student types about the person to invite (R5)."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    job_title: str = Field(min_length=1, max_length=150)
    email: EmailStr

    @field_validator("email")
    @classmethod
    def _lowercase(cls, value: str) -> str:
        return value.lower()


class StudentInvitation(BaseModel):
    first_name: str
    last_name: str
    job_title: str
    email: str
    status: InvitationStatus
    sent_at: datetime | None = None
    expires_at: datetime | None = None


class StudentMentor(BaseModel):
    name: str
    job_title: str | None = None
    email: str


class StudentMentorResponse(BaseModel):
    # False until the student has a confirmed placement.
    eligible: bool
    mentor: StudentMentor | None = None
    invitation: StudentInvitation | None = None


class InvitationRow(BaseModel):
    invitation_id: UUID
    mentor_name: str
    email: str
    job_title: str
    student_id: int
    student_code: str | None = None
    student_name: str
    company_name: str
    status: InvitationStatus
    sent_at: datetime | None = None
    expires_at: datetime | None = None
    accepted_at: datetime | None = None
    resend_requested_at: datetime | None = None
    # The assignment this invitation created, while it is still active.
    assignment_id: UUID | None = None
    email_sent: bool | None = None


class TokenRequest(BaseModel):
    """The emailed token travels in the body, never in a URL the server logs."""

    model_config = ConfigDict(extra="forbid")

    token: str = Field(min_length=1, max_length=200)


class InvitationView(BaseModel):
    """What the accept page may show. Everything but ``state`` is empty for a dead link."""

    state: Literal["open", "expired", "used", "invalid"]
    mentor_name: str | None = None
    email: str | None = None
    has_account: bool | None = None
    student_name: str | None = None
    student_code: str | None = None
    company_name: str | None = None
    start_date: date | None = None
    end_date: date | None = None
    advisor_name: str | None = None
    expires_at: datetime | None = None


class EndMentorAssignment(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    reason: str = Field(min_length=1, max_length=500)
