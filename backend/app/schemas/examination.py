from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.coop_visit import CoopVisitResponse


ExaminationStatus = Literal["scheduled", "completed", "cancelled"]


class ExaminationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    internship_id: UUID
    exam_date: datetime
    location: str | None = Field(default=None, max_length=255)
    examiners: str | None = Field(default=None, max_length=2000)
    result: str | None = Field(default=None, max_length=2000)
    grade: str | None = Field(default=None, max_length=10)
    status: ExaminationStatus = "scheduled"

    @field_validator("exam_date")
    @classmethod
    def require_timezone(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("exam_date must include a timezone")
        return value

    @field_validator("location", "examiners", "result", "grade")
    @classmethod
    def normalize_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class ExaminationUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    exam_date: datetime | None = None
    location: str | None = Field(default=None, max_length=255)
    examiners: str | None = Field(default=None, max_length=2000)
    result: str | None = Field(default=None, max_length=2000)
    grade: str | None = Field(default=None, max_length=10)
    status: ExaminationStatus | None = None

    @field_validator("exam_date")
    @classmethod
    def require_timezone(cls, value: datetime | None) -> datetime | None:
        if value is not None and (
            value.tzinfo is None or value.utcoffset() is None
        ):
            raise ValueError("exam_date must include a timezone")
        return value

    @field_validator("location", "examiners", "result", "grade")
    @classmethod
    def normalize_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class ExaminationResponse(BaseModel):
    examination_id: UUID
    internship_id: UUID
    student_id: int
    student_code: str | None = None
    student_name: str
    company_name: str
    position_name: str
    exam_date: datetime
    location: str | None = None
    examiners: str | None = None
    result: str | None = None
    grade: str | None = None
    status: ExaminationStatus
    created_by_staff_id: UUID | None = None
    created_at: datetime
    updated_at: datetime


class StaffRecordsResponse(BaseModel):
    internship_id: UUID
    visits: list[CoopVisitResponse] = Field(default_factory=list)
    examinations: list[ExaminationResponse] = Field(default_factory=list)
