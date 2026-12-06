from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


TimesheetStatus = Literal["pending", "approved", "rejected"]
ReviewStatus = Literal["approved", "rejected"]


class TimesheetCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    week_start_date: date
    week_end_date: date
    total_hours: float = Field(gt=0, le=168)
    description: str | None = None

    @model_validator(mode="after")
    def validate_week(self):
        if self.week_end_date < self.week_start_date:
            raise ValueError("week_end_date must not be before week_start_date")
        return self

    @field_validator("description")
    @classmethod
    def normalize_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class TimesheetReview(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: ReviewStatus
    review_note: str | None = None

    @field_validator("review_note")
    @classmethod
    def normalize_note(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class TimesheetResponse(BaseModel):
    timesheet_id: UUID
    student_id: int
    student_code: str | None = None
    student_name: str
    internship_id: UUID
    company_name: str
    position_name: str
    week_start_date: date
    week_end_date: date
    total_hours: float
    description: str | None = None
    status: TimesheetStatus
    review_note: str | None = None
    reviewed_by: UUID | None = None
    reviewed_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
