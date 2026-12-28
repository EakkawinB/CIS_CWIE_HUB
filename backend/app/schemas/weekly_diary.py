from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.timesheet import TimesheetResponse

DiaryStatus = Literal["draft", "submitted", "acknowledged", "returned"]


class DiaryDraft(BaseModel):
    """What the autosave sends; it may still be empty."""

    model_config = ConfigDict(extra="forbid")

    work_content: str = Field(default="", max_length=10000)
    problems: str | None = Field(default=None, max_length=10000)

    @field_validator("problems")
    @classmethod
    def blank_is_none(cls, value: str | None) -> str | None:
        return (value or "").strip() or None


class DiarySubmit(DiaryDraft):
    @field_validator("work_content")
    @classmethod
    def something_was_done(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("work_content must not be empty")
        return value.strip()


class DiaryDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Literal["acknowledged", "returned"]
    note: str | None = Field(default=None, max_length=5000)
    # The version the advisor read.
    updated_at: datetime


class DiaryResponse(BaseModel):
    diary_id: UUID
    work_content: str
    problems: str | None
    status: DiaryStatus
    submitted_at: datetime | None
    late: bool
    review_note: str | None
    updated_at: datetime


class DiaryReviewRow(DiaryResponse):
    student_code: str
    student_name: str
    company_name: str
    week_no: int
    start_date: date
    end_date: date
    due_at: datetime


class WeekResponse(BaseModel):
    period_id: UUID
    week_no: int
    start_date: date
    end_date: date
    due_at: datetime
    open: bool
    diary: DiaryResponse | None
    timesheet: TimesheetResponse | None


class WeeksResponse(BaseModel):
    internship_id: UUID | None
    writable: bool
    confirmed_hours: float
    min_total_hours: int | None
    weeks: list[WeekResponse]


class WeekStudent(BaseModel):
    student_id: int
    student_code: str
    student_name: str
    company_name: str


class ReopenRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: str = Field(default="", max_length=5000)


class HoursSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # Must be sent; null removes the minimum.
    min_total_hours: int | None = Field(ge=0, le=100000)
