"""Unauthenticated, read-only endpoints for the landing and sign-in pages."""

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.core.rate_limit import (
    RateLimitBackendUnavailable,
    RedisFixedWindowLimiter,
)
from app.database import get_db
from app.schemas.public import LandingResponse, OtpPolicy
from app.services import public_service

# Thailand has no daylight saving, so a fixed offset needs no tz database.
BANGKOK = timezone(timedelta(hours=7))

# Same per-IP budget as request-otp: a campus shares one NAT address.
_IP_LIMITER = RedisFixedWindowLimiter(
    limit=300, window_seconds=15 * 60, prefix="public:ip"
)


async def _limit_by_ip(request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    try:
        retry_after = await _IP_LIMITER.retry_after(client_ip)
    except RateLimitBackendUnavailable:
        # Public, read-only data: a Redis outage must not blank the landing page.
        return
    if retry_after is not None:
        raise HTTPException(
            status_code=429,
            detail="Too many requests",
            headers={"Retry-After": str(retry_after)},
        )


router = APIRouter(
    prefix="/public",
    tags=["Public"],
    dependencies=[Depends(_limit_by_ip)],
)


@router.get("/landing", response_model=LandingResponse)
def get_landing(db: Session = Depends(get_db)):
    return public_service.get_landing(db, datetime.now(BANGKOK).date())


@router.get("/otp-policy", response_model=OtpPolicy)
def get_otp_policy(db: Session = Depends(get_db)):
    return public_service.get_otp_policy(db)
