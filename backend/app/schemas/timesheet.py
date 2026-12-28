from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

TimesheetStatus = Literal["draft", "submitted", "approved", "revision_requested"]


class TimesheetSubmit(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reported_hours: float = Field(ge=0, le=168)


class TimesheetDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Literal["approved", "revision_requested"]
    # Left out, the student's figure is confirmed.
    approved_hours: float | None = Field(default=None, ge=0, le=168)
    note: str | None = Field(default=None, max_length=5000)
    # The version the mentor read.
    updated_at: datetime


class TimesheetResponse(BaseModel):
    timesheet_id: UUID
    status: TimesheetStatus
    reported_hours: float | None
    approved_hours: float | None
    submitted_at: datetime | None
    late: bool
    review_note: str | None
    updated_at: datetime


class TimesheetReviewRow(TimesheetResponse):
    student_code: str
    student_name: str
    company_name: str
    week_no: int
    start_date: date
    end_date: date
    due_at: datetime
