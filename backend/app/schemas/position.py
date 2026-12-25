from datetime import date
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
PositionStatus = Literal["open", "closed"]


class PositionCreate(BaseModel):
    company_id: UUID
    position_name: Name
    description: str | None = None
    requirements: list[str] | None = None
    salary: Decimal | None = Field(default=None, ge=0)
    project_topic: str | None = None
    capacity: int | None = Field(default=None, ge=1)
    start_date: date | None = None
    end_date: date | None = None
    status: PositionStatus = "open"
    job_field_id: UUID | None = None
    required_skills: str | None = None
    application_deadline: date | None = None


class PositionUpdate(BaseModel):
    company_id: UUID | None = None
    position_name: Name | None = None
    description: str | None = None
    requirements: list[str] | None = None
    salary: Decimal | None = Field(default=None, ge=0)
    project_topic: str | None = None
    capacity: int | None = Field(default=None, ge=1)
    start_date: date | None = None
    end_date: date | None = None
    status: PositionStatus | None = None
    job_field_id: UUID | None = None
    required_skills: str | None = None
    application_deadline: date | None = None

    @field_validator("company_id", "position_name", "status", mode="before")
    @classmethod
    def not_null(cls, value):
        if value is None:
            raise ValueError("cannot be empty")
        return value


class PositionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    position_id: UUID
    company_id: UUID
    position_name: str
    description: str | None = None
    requirements: list[str] | None = None
    salary: Decimal | None = None
    project_topic: str | None = None
    capacity: int | None = None
    start_date: date | None = None
    end_date: date | None = None
    status: str
    job_field_id: UUID | None = None
    required_skills: str | None = None
    application_deadline: date | None = None
    # Places used; filled in for Department staff only.
    taken: int | None = None
