from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator


ApplicationStatus = Literal[
    "pending_review",
    "interview_passed",
    "interview_rejected",
    "placement_offered",
    "placement_rejected",
    "confirmed",
    "declined",
    "withdrawn",
]
InternshipStatus = Literal["placed", "closed", "cancelled"]


def _stripped(value: str | None) -> str | None:
    return value.strip() or None if value is not None else None


class ApplicationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    position_id: UUID
    # Keep a copy of the profile resume with this application (R12).
    use_profile_resume: bool = False


class InterviewScheduleRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    interview_at: datetime
    # A place or an online link (R7).
    interview_location: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]

    @field_validator("interview_at")
    @classmethod
    def require_timezone(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("interview_at must include a timezone")
        return value


class InterviewResultRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    passed: bool


class NotChosenRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # Needed only to take back an offer (R32).
    reason: str | None = Field(default=None, max_length=500)

    _clean = field_validator("reason")(_stripped)


class StepBackRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class PlacementDatesRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    start_date: date
    end_date: date

    @model_validator(mode="after")
    def check_range(self):
        if self.end_date < self.start_date:
            raise ValueError("end_date must not be before start_date")
        return self


class CancelPlacementRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class ApplicationSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # Must be sent; null removes the limit.
    max_concurrent_applications: int | None = Field(ge=1, le=1000)


class ApplicationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    application_id: UUID
    student_id: int
    position_id: UUID
    company_name: str | None = None
    position_name: str | None = None
    status: ApplicationStatus
    closed_reason: str | None = None
    interview_at: datetime | None = None
    interview_location: str | None = None
    start_date: date | None = None
    end_date: date | None = None
    has_resume: bool = False
    applied_at: datetime
    created_at: datetime
    updated_at: datetime


class StaffApplicationResponse(ApplicationResponse):
    """What Department staff see: the internal note and who recorded the result too."""

    student_name: str | None = None
    student_code: str | None = None
    rejection_reason: str | None = None
    outcome_recorded_by: UUID | None = None
    outcome_recorded_at: datetime | None = None
    # Set on an action: None when there was nothing to send.
    email_sent: bool | None = None


class InternshipResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    internship_id: UUID
    application_id: UUID
    student_id: int
    position_id: UUID
    status: InternshipStatus
    start_date: date | None = None
    end_date: date | None = None
    placed_at: datetime
    closed_at: datetime | None = None
    closed_by_staff_id: UUID | None = None
    created_at: datetime
    updated_at: datetime


class MatchingResponse(BaseModel):
    active_applications: list[ApplicationResponse] = Field(default_factory=list)
    internship: InternshipResponse | None = None
    application_history: list[ApplicationResponse] = Field(default_factory=list)
    # False until confirming is open (R32): the button follows the server.
    confirm_enabled: bool = False
    # What confirming still waits for (R38).
    documents_set_up: bool = False
    missing_documents: list[str] = Field(default_factory=list)


class StaffApplicationListResponse(BaseModel):
    items: list[StaffApplicationResponse]
    page: int
    page_size: int
    total: int


class AdvisorApplicationItem(BaseModel):
    application_id: UUID
    student_id: int
    student_code: str | None = None
    student_name: str
    position_id: UUID
    company_name: str | None = None
    position_name: str | None = None
    status: ApplicationStatus
    applied_at: datetime
