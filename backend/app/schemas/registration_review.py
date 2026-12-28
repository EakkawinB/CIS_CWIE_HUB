from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict

from app.schemas.student_registration import RegistrationCheck


class RosterRow(BaseModel):
    """What the roster says about the typed student ID."""

    first_name: str
    last_name: str
    email: str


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
    email: str
    roster: RosterRow | None
    warnings: list[Literal["not_on_roster", "name_differs", "email_differs", "email_not_id", "duplicate"]]
    blocked: Literal["already_approved", "email_in_use"] | None


class Queue(BaseModel):
    items: list[QueueItem]
    total: int


class TranscriptLink(BaseModel):
    url: str


class Decision(BaseModel):
    status: Literal["approved", "rejected"]
    email_sent: bool


class ApproveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # Staff saw the differences from the roster and still approve.
    confirm: bool = False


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
