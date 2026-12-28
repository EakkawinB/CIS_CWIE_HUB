"""Endpoints that need no sign-in: the landing and sign-in pages, and the mentor's emailed link."""

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.config import settings
from app.core import dependencies
from app.core.cors import allowed_origins
from app.core.rate_limit import (
    RateLimitBackendUnavailable,
    RedisFixedWindowLimiter,
)
from app.database import get_db
from app.schemas.mentor_invitation import InvitationView, TokenRequest
from app.schemas.public import LandingResponse, OtpPolicy
from app.services import mentor_invitation_service, public_service, session_service
from app.services.audit_service import record_audit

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


async def _signed_in(request: Request, db: Session) -> dict | None:
    """The session behind this request when it is a good one; never a refusal."""
    try:
        payload = await dependencies._verified_payload(request, await dependencies.security(request))
        return dependencies.get_current_user(request, payload, db)
    except HTTPException as error:
        if error.status_code >= 500:
            raise
        return None


@router.post("/mentor-invitations/view", response_model=InvitationView)
def view_mentor_invitation(data: TokenRequest, db: Session = Depends(get_db)):
    return mentor_invitation_service.view_invitation(db, data.token)


@router.post("/mentor-invitations/new-link", status_code=204)
def ask_for_a_new_link(data: TokenRequest, db: Session = Depends(get_db)):
    mentor_invitation_service.request_new_link(db, data.token)


@router.post("/mentor-invitations/accept")
async def accept_mentor_invitation(data: TokenRequest, request: Request, db: Session = Depends(get_db)):
    """Accept by pressing the button (R5). A new mentor is signed in with it."""
    # Accepting can set a session cookie, so only our own pages may ask for it.
    origin = request.headers.get("origin")
    if origin and origin.rstrip("/") not in allowed_origins(settings):
        raise HTTPException(status_code=403, detail="Origin not allowed")

    accepted = mentor_invitation_service.accept_invitation(db, data.token, await _signed_in(request, db))
    record_audit(
        db,
        {"email": accepted.email, "role": "mentor"},
        request,
        "mentor_invitation.accept",
        target_type="mentor_invitation",
        target_id=accepted.invitation_id,
        details={"new_account": accepted.new_account},
    )
    response = JSONResponse({"accepted": True, "new_account": accepted.new_account})
    if accepted.new_account:
        issued = await session_service.issue_session(
            db,
            user_id=accepted.user_id,
            profile_id=str(accepted.mentor_id),
            email=accepted.email,
            role="mentor",
            login_method="invitation",
            ip=request.client.host if request.client else None,
            user_agent=request.headers.get("user-agent"),
        )
        session_service.set_session_cookies(response, issued)
    return response
