from datetime import datetime
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    model_validator,
)


class SystemSettingsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    maintenance_mode: StrictBool | None = None
    otp_ttl_seconds: int | None = Field(default=None, ge=30, le=3600)
    max_upload_size_mb: int | None = Field(default=None, ge=1, le=1024)

    @model_validator(mode="after")
    def require_one_field(self):
        if not self.model_fields_set:
            raise ValueError("At least one setting must be provided")
        return self


class SystemSettingsResponse(BaseModel):
    maintenance_mode: bool
    otp_ttl_seconds: int
    max_upload_size_mb: int
    updated_by: UUID | None = None
    updated_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class SystemStatusResponse(BaseModel):
    """Public status intentionally exposes only the maintenance flag."""

    maintenance_mode: bool
