from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict

from app.schemas.student_registration import RegistrationCheck


class QueueItem(BaseModel):
    """One waiting request. The transcript path is never sent."""

    registration_id: UUID
    student_code: str
    first_name: str
    last_name: str
    gpax: float
    earned_credits: int
    auto_check_passed: bool
    checks: list[RegistrationCheck]
    submitted_at: datetime


class Queue(BaseModel):
    items: list[QueueItem]
    total: int


class TranscriptLink(BaseModel):
    url: str


class Decision(BaseModel):
    status: Literal["approved", "rejected"]
    email_sent: bool


class RejectRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: str


class WindowRequest(BaseModel):
    """Whole days in Asia/Bangkok; the closing day is included. Both empty = closed."""

    model_config = ConfigDict(extra="forbid")

    opens_on: date | None
    closes_on: date | None


class Window(BaseModel):
    year_be: int
    opens_on: date | None
    closes_on: date | None
    is_open: bool
    thresholds_set: bool
