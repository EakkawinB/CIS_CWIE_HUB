"""
KMUTNB ICIT SSO sign-in endpoints.

``GET /auth/sso/authorize`` -> authorization URL for the browser
``GET /auth/sso/callback``  -> code exchange, role resolution, app JWT handoff

Both endpoints are public on purpose: they *are* the sign-in flow, exactly like
``POST /auth/request-otp`` and ``POST /auth/verify-otp``. The role is still read
from ``public.users`` on the server (never from the request), so an SSO sign in
grants exactly the same access as an OTP sign in for the same account.
"""

import secrets
import urllib.parse
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import RedirectResponse
from jose import JWTError, jwt
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.user import User

# Reuse the single role/profile resolver from the OTP login flow so an SSO sign
# in and an OTP sign in can never disagree about a user's role or profile id.
from app.routers.auth import _login_identity, _lookup_role
from app.services import session_service, sso_service


router = APIRouter(
    prefix="/auth/sso",
    tags=["Authentication"],
)

STATE_TYPE = "kmutnb_sso_state"
STATE_TTL_MINUTES = 10
FRONTEND_FALLBACK_URL = "http://localhost:3000"
CALLBACK_PATH = "/login/sso"

# OAuth error codes from the provider mapped onto the codes the frontend knows.
PROVIDER_ERROR_CODES = {
    "access_denied": "access_denied",
    "consent_required": "access_denied",
    "login_required": "invalid_state",
    "invalid_request": "invalid_response",
    "invalid_scope": "invalid_response",
}


def _frontend_url() -> str:
    return (settings.FRONTEND_URL or FRONTEND_FALLBACK_URL).rstrip("/")


def _create_state() -> str:
    """
    CSRF token for the authorization request.

    It is signed with the app secret and expires quickly, so the callback can
    be trusted without server-side storage (Redis may be unavailable).
    """
    now = datetime.now(timezone.utc)
    payload = {
        "type": STATE_TYPE,
        "nonce": secrets.token_urlsafe(16),
        "iat": now,
        "exp": now + timedelta(minutes=STATE_TTL_MINUTES),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def _is_valid_state(state: Optional[str]) -> bool:
    if not state:
        return False
    try:
        payload = jwt.decode(
            state,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
        )
    except JWTError:
        return False
    return isinstance(payload, dict) and payload.get("type") == STATE_TYPE


def _redirect_with_error(code: str) -> RedirectResponse:
    """Send the browser back to the SPA with a code it can translate."""
    params = urllib.parse.urlencode({"error": code})
    return RedirectResponse(
        url=f"{_frontend_url()}{CALLBACK_PATH}#{params}",
        status_code=status.HTTP_302_FOUND,
    )


def _resolve_account(
    db: Session,
    user_info: Dict[str, Any],
) -> Tuple[str, Optional[Tuple[str, str]]]:
    """
    Match the SSO profile to an existing CWIE account.

    Returns ``(email, (role, profile_id))``; the tuple is ``None`` when the
    person has no account in this system.
    """
    for candidate in sso_service.candidate_emails(user_info):
        identity = _lookup_role(candidate, db)
        if identity is not None:
            return candidate, identity
    return "", None


@router.get("/status")
def sso_status() -> Dict[str, Any]:
    """Report whether SSO can be used, without exposing any credentials."""
    return {
        "enabled": sso_service.is_enabled(),
        "missing": sso_service.missing_configuration(),
    }


@router.get("/authorize")
def sso_authorize() -> Dict[str, Any]:
    """
    Return the KMUTNB ICIT SSO URL the browser must navigate to.

    A 503 with a stable ``detail`` value is returned while the client id/secret
    are not configured, so the login card can explain the situation instead of
    spinning forever.
    """
    if not settings.KMUTNB_SSO_LOGIN_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="sso_disabled",
        )

    missing = sso_service.missing_configuration()
    if missing:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"SSO configuration missing: {', '.join(missing)}",
        )

    return {
        "enabled": True,
        "authorization_url": sso_service.authorization_url(_create_state()),
    }


@router.get("/callback")
async def sso_callback(
    request: Request,
    code: Optional[str] = None,
    state: Optional[str] = None,
    error: Optional[str] = None,
    db: Session = Depends(get_db),
) -> RedirectResponse:
    """
    Handle the provider redirect: exchange the code, resolve the account and
    hand a signed app JWT back to the SPA.

    The JWT travels in the URL fragment, which browsers never send to a server
    and never include in the ``Referer`` header.
    """
    if error:
        return _redirect_with_error(PROVIDER_ERROR_CODES.get(error, "access_denied"))

    if not code:
        return _redirect_with_error("invalid_response")

    if not _is_valid_state(state):
        return _redirect_with_error("invalid_state")

    if sso_service.missing_configuration():
        return _redirect_with_error("sso_not_configured")

    try:
        # Blocking HTTP calls: keep them off the event loop.
        token_response = await run_in_threadpool(
            sso_service.exchange_code_for_token, code
        )
        user_info = await run_in_threadpool(
            sso_service.fetch_user_info, token_response["access_token"]
        )
    except sso_service.SSOError:
        return _redirect_with_error("sso_unavailable")
    except Exception:
        # Defensive: an unexpected failure must still land the user on a page
        # that explains what happened instead of a raw API error page.
        return _redirect_with_error("unknown")

    email, identity = await run_in_threadpool(_resolve_account, db, user_info)
    if identity is None:
        return _redirect_with_error("no_account")

    role, profile_id = identity
    user = (
        db.query(User)
        .filter(func.lower(User.email) == email.lower(), User.is_active == True)
        .first()
    )
    if user is None:
        return _redirect_with_error("no_account")

    # An account with several roles starts in the one used last (R12).
    role, profile_id, _roles = _login_identity(db, user, role, profile_id)

    # Server-side session (module 2b). Redis down: no cookie, no token.
    try:
        issued = await session_service.issue_session(
            db,
            user_id=user.user_id,
            profile_id=profile_id,
            email=email,
            role=role,
            login_method="sso",
            ip=request.client.host if request.client else None,
            user_agent=request.headers.get("user-agent"),
        )
    except HTTPException:
        return _redirect_with_error("sso_unavailable")
    access_token = issued.token

    params = urllib.parse.urlencode(
        {
            "access_token": access_token,
            "token_type": "bearer",
            "role": role,
            "profile_id": profile_id,
            "email": email,
        }
    )
    response = RedirectResponse(
        url=f"{_frontend_url()}{CALLBACK_PATH}#{params}",
        status_code=status.HTTP_302_FOUND,
    )
    session_service.set_session_cookies(response, issued)
    return response
