from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


VisitorRole = Literal["staff", "advisor"]
CoopVisitStatus = Literal["scheduled", "completed", "cancelled"]


class CoopVisitCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    internship_id: UUID
    visitor_role: VisitorRole
    visitor_id: UUID
    visit_date: date
    summary: str | None = Field(default=None, max_length=5000)
    recommendation: str | None = Field(default=None, max_length=5000)
    status: CoopVisitStatus = "scheduled"

    @field_validator("summary", "recommendation")
    @classmethod
    def normalize_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class CoopVisitUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    visitor_role: VisitorRole | None = None
    visitor_id: UUID | None = None
    visit_date: date | None = None
    summary: str | None = Field(default=None, max_length=5000)
    recommendation: str | None = Field(default=None, max_length=5000)
    status: CoopVisitStatus | None = None

    @field_validator("summary", "recommendation")
    @classmethod
    def normalize_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class CoopVisitResponse(BaseModel):
    visit_id: UUID
    internship_id: UUID
    student_id: int
    student_code: str | None = None
    student_name: str
    company_name: str
    position_name: str
    visitor_role: VisitorRole
    visitor_id: UUID
    visitor_name: str
    visit_date: date
    summary: str | None = None
    recommendation: str | None = None
    status: CoopVisitStatus
    created_by_staff_id: UUID | None = None
    created_at: datetime
    updated_at: datetime
