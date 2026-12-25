from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, StringConstraints, field_validator

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class JobFieldCreate(BaseModel):
    name: Name
    is_active: bool = True


class JobFieldUpdate(BaseModel):
    name: Name | None = None
    is_active: bool | None = None

    @field_validator("name", "is_active", mode="before")
    @classmethod
    def not_null(cls, value):
        if value is None:
            raise ValueError("cannot be empty")
        return value


class JobFieldResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    job_field_id: UUID
    name: str
    is_active: bool
