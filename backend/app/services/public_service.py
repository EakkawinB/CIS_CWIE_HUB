"""Read-only data for the landing page and the sign-in screen."""

from datetime import date

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.config import settings
from app.core.academic_year import current_academic_year
from app.models.company import Company
from app.models.cwie_setting import CwieSetting
from app.models.internship import Internship
from app.models.position import Position
from app.models.system_setting import SystemSetting
from app.schemas.public import (
    LandingResponse,
    OtpPolicy,
    PublicCompany,
    PublicEligibility,
    PublicPosition,
)
from app.services.position_capacity import occupies_a_place, placed_count

LANDING_POSITION_LIMIT = 3

# What runs today when no settings row exists.
DEFAULT_OTP_POLICY = OtpPolicy(
    expires_seconds=settings.OTP_TTL_SECONDS,
    max_attempts=5,
    lock_seconds=settings.OTP_LOCK_SECONDS,
    resend_seconds=30,
)


def position_open_to(student_row_id: int):
    """A position proposed by a student is that student's alone (R12)."""
    return or_(Position.proposed_by_student_id.is_(None), Position.proposed_by_student_id == student_row_id)


def visible_company():
    return (Company.is_active.is_(True), Company.status == "active")


def _positions(db: Session, today: date) -> list[PublicPosition]:
    placed = (
        db.query(Internship.position_id, placed_count().label("placed"))
        .filter(occupies_a_place())
        .group_by(Internship.position_id)
        .subquery()
    )
    rows = (
        db.query(Position, Company)
        .join(Company, Position.company_id == Company.company_id)
        .outerjoin(placed, placed.c.position_id == Position.position_id)
        .filter(
            *visible_company(),
            Position.status == "open",
            Position.proposed_by_student_id.is_(None),
            or_(
                Position.application_deadline.is_(None),
                Position.application_deadline >= today,
            ),
            # NULL capacity means unlimited.
            or_(
                Position.capacity.is_(None),
                func.coalesce(placed.c.placed, 0) < Position.capacity,
            ),
        )
        .order_by(
            Position.application_deadline.asc().nulls_last(),
            Position.position_name,
        )
        .limit(LANDING_POSITION_LIMIT)
        .all()
    )
    return [
        PublicPosition(
            position_id=position.position_id,
            position_name=position.position_name,
            company_name=company.company_name,
            province=company.province,
            application_deadline=position.application_deadline,
        )
        for position, company in rows
    ]


def _https_only(url: str | None) -> str | None:
    return url if url and url.startswith("https://") else None


def _companies(db: Session) -> list[PublicCompany]:
    rows = (
        db.query(Company)
        .filter(*visible_company(), Company.show_on_landing.is_(True))
        .order_by(Company.company_name)
        .all()
    )
    return [
        PublicCompany(
            company_id=company.company_id,
            company_name=company.company_name,
            logo_url=_https_only(company.logo_url),
        )
        for company in rows
    ]


def _eligibility(db: Session) -> PublicEligibility:
    year = current_academic_year(db)
    row = None
    if year is not None:
        row = (
            db.query(CwieSetting)
            .filter(CwieSetting.academic_year_id == year.year_id)
            .first()
        )
    return PublicEligibility(
        min_gpax=None if row is None or row.min_gpax is None else float(row.min_gpax),
        min_earned_credits=None if row is None else row.min_earned_credits,
        max_earned_credits=None if row is None else row.max_earned_credits,
    )


def get_landing(db: Session, today: date) -> LandingResponse:
    return LandingResponse(
        positions=_positions(db, today),
        companies=_companies(db),
        eligibility=_eligibility(db),
    )


def get_otp_policy(db: Session) -> OtpPolicy:
    row = db.get(SystemSetting, 1)
    internal = settings.OTP_INTERNAL_ENABLED
    if row is None:
        return DEFAULT_OTP_POLICY.model_copy(
            update={"internal_otp_enabled": internal}
        )
    return OtpPolicy(
        expires_seconds=row.otp_ttl_seconds,
        max_attempts=row.otp_max_attempts,
        lock_seconds=row.otp_lock_seconds,
        resend_seconds=row.otp_resend_seconds,
        internal_otp_enabled=internal,
    )
