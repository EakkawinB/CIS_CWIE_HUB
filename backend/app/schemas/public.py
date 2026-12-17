"""Responses of the unauthenticated endpoints. Every field here is public."""

from datetime import date
from uuid import UUID

from pydantic import BaseModel


class PublicPosition(BaseModel):
    position_id: UUID
    position_name: str
    company_name: str
    province: str | None
    application_deadline: date | None


class PublicCompany(BaseModel):
    company_id: UUID
    company_name: str
    logo_url: str | None


class PublicEligibility(BaseModel):
    # float, not Decimal: Decimal would reach the browser as a string.
    min_gpax: float | None
    min_earned_credits: int | None
    max_earned_credits: int | None


class LandingResponse(BaseModel):
    positions: list[PublicPosition]
    companies: list[PublicCompany]
    eligibility: PublicEligibility


class OtpPolicy(BaseModel):
    expires_seconds: int
    max_attempts: int
    lock_seconds: int
    resend_seconds: int
    # False when Admin has turned e-mail OTP off for university roles (R12):
    # the sign-in page then offers SSO only, except for mentors.
    internal_otp_enabled: bool = True
