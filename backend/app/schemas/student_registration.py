from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class RegistrationCheck(BaseModel):
    rule: Literal["min_earned_credits", "min_gpax"]
    passed: bool
    value: float
    limit: float


class RegistrationRecord(BaseModel):
    status: Literal["submitted", "approved", "rejected"]
    submitted_at: datetime
    gpax: float
    earned_credits: int
    auto_check_passed: bool
    checks: list[RegistrationCheck]
    review_note: str | None


class RegistrationWindow(BaseModel):
    is_open: bool
    opens_at: datetime | None
    closes_at: datetime | None


class RegistrationRules(BaseModel):
    min_gpax: float | None
    min_earned_credits: int | None
    max_earned_credits: int | None


class MyRegistration(BaseModel):
    """What the signed-in student sees. The transcript path is never sent."""

    eligibility_status: Literal["not_registered", "pending", "approved", "rejected"]
    student_code: str
    first_name: str
    last_name: str
    first_name_en: str | None
    last_name_en: str | None
    window: RegistrationWindow
    rules: RegistrationRules
    max_upload_mb: int
    latest: RegistrationRecord | None
