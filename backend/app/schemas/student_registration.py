from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class RegistrationCheck(BaseModel):
    rule: Literal["min_earned_credits", "min_gpax"]
    passed: bool
    value: float
    limit: float


class RegistrationWindow(BaseModel):
    is_open: bool
    opens_at: datetime | None
    closes_at: datetime | None


class RegistrationRules(BaseModel):
    min_gpax: float | None
    min_earned_credits: int | None
    max_earned_credits: int | None


class RegistrationForm(BaseModel):
    """What the public form needs before anything is typed."""

    window: RegistrationWindow
    rules: RegistrationRules
    max_upload_mb: int


class RegistrationReceipt(BaseModel):
    """What the sender is told. It never depends on who is on the roster."""

    submitted_at: datetime
    gpax: float
    earned_credits: int
    checks: list[RegistrationCheck]
    max_upload_mb: int
