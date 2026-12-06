from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


WeeklyDiaryStatus = Literal["pending", "approved", "rejected"]
DiaryReviewStatus = Literal["approved", "rejected"]


class WeeklyDiaryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    week_start_date: date
    week_end_date: date
    work_content: str = Field(min_length=1, max_length=10000)
    problems: str | None = Field(default=None, max_length=10000)
    total_hours: float = Field(gt=0, le=168)

    @model_validator(mode="after")
    def validate_week(self):
        if self.week_end_date < self.week_start_date:
            raise ValueError("week_end_date must not be before week_start_date")
        return self

    @field_validator("work_content")
    @classmethod
    def normalize_work_content(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("work_content must not be empty")
        return normalized

    @field_validator("problems")
    @classmethod
    def normalize_problems(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class WeeklyDiaryReview(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: DiaryReviewStatus
    review_note: str | None = Field(default=None, max_length=5000)

    @field_validator("review_note")
    @classmethod
    def normalize_note(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class WeeklyDiaryResponse(BaseModel):
    diary_id: UUID
    student_id: int
    student_code: str | None = None
    student_name: str
    internship_id: UUID
    company_name: str
    position_name: str
    week_start_date: date
    week_end_date: date
    work_content: str
    problems: str | None = None
    total_hours: float
    status: WeeklyDiaryStatus
    review_note: str | None = None
    reviewed_by: UUID | None = None
    reviewed_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
