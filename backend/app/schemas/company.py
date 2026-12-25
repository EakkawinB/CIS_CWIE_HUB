from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from app.schemas.position import PositionResponse

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
CompanyStatus = Literal["active", "paused", "blocked"]
Reason = Annotated[str, StringConstraints(max_length=500)]


class CompanyCreate(BaseModel):
    company_name: Name
    status: CompanyStatus = "active"
    status_reason: Reason | None = None
    show_on_landing: bool = False
    industry: str | None = None
    description: str | None = None
    logo_url: str | None = None
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    province: str | None = None
    website: str | None = None


class CompanyUpdate(BaseModel):
    company_name: Name | None = None
    status: CompanyStatus | None = None
    status_reason: Reason | None = None
    show_on_landing: bool | None = None
    industry: str | None = None
    description: str | None = None
    logo_url: str | None = None
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    province: str | None = None
    website: str | None = None
    is_active: bool | None = None

    @field_validator("company_name", "status", "show_on_landing", "is_active", mode="before")
    @classmethod
    def not_null(cls, value):
        if value is None:
            raise ValueError("cannot be empty")
        return value


class CompanyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    company_id: UUID
    company_name: str
    industry: str | None = None
    description: str | None = None
    logo_url: str | None = None
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    province: str | None = None
    website: str | None = None
    is_active: bool
    status: str
    status_reason: str | None = None
    show_on_landing: bool
    created_at: datetime
    updated_at: datetime

class CompanyBrowseResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    company_id: UUID
    company_name: str
    industry: str | None = None
    description: str | None = None
    logo_url: str | None = None
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    province: str | None = None
    website: str | None = None

    positions: list[PositionResponse] = Field(default_factory=list)