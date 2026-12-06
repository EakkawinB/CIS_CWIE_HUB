from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    field_validator,
    model_validator,
)


AnnouncementPriority = Literal["normal", "important", "critical"]
AnnouncementTarget = Literal["all", "student", "advisor", "mentor", "staff"]

_TEXT_FIELDS = ("title_th", "title_en", "body_th", "body_en")


def _normalize_text(value: str | None, field: str) -> str | None:
    if value is None:
        return None
    normalized = value.strip()
    if not normalized:
        raise ValueError(f"{field} must not be empty")
    return normalized


class AnnouncementCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title_th: str = Field(min_length=1, max_length=200)
    title_en: str = Field(min_length=1, max_length=200)
    body_th: str = Field(min_length=1, max_length=20000)
    body_en: str = Field(min_length=1, max_length=20000)
    priority: AnnouncementPriority = "normal"
    target: AnnouncementTarget = "all"
    is_active: StrictBool = True

    @field_validator(*_TEXT_FIELDS)
    @classmethod
    def normalize_text(cls, value: str, info):
        return _normalize_text(value, info.field_name)


class AnnouncementUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title_th: str | None = Field(default=None, min_length=1, max_length=200)
    title_en: str | None = Field(default=None, min_length=1, max_length=200)
    body_th: str | None = Field(default=None, min_length=1, max_length=20000)
    body_en: str | None = Field(default=None, min_length=1, max_length=20000)
    priority: AnnouncementPriority | None = None
    target: AnnouncementTarget | None = None
    is_active: StrictBool | None = None

    @field_validator(*_TEXT_FIELDS)
    @classmethod
    def normalize_text(cls, value: str | None, info):
        return _normalize_text(value, info.field_name)

    @model_validator(mode="after")
    def require_one_field(self):
        if not self.model_fields_set:
            raise ValueError("At least one field must be provided")
        for name in self.model_fields_set:
            if getattr(self, name) is None:
                raise ValueError(f"{name} must not be null")
        return self


class AnnouncementResponse(BaseModel):
    announcement_id: UUID
    title_th: str
    title_en: str
    body_th: str
    body_en: str
    priority: AnnouncementPriority
    target: AnnouncementTarget
    is_active: bool
    created_by: UUID | None = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AnnouncementListResponse(BaseModel):
    items: list[AnnouncementResponse]
    page: int
    page_size: int
    total: int
