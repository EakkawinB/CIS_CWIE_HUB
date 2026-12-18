"""
KMUTNB ICIT SSO sign-in endpoints.

``GET /auth/sso/authorize`` -> authorization URL for the browser
``GET /auth/sso/callback``  -> code exchange, role resolution, app JWT handoff

Both endpoints are public on purpose: they *are* the sign-in flow, exactly like
``POST /auth/request-otp`` and ``POST /auth/verify-otp``. The role is still read
from ``public.users`` on the server (never from the request), so an SSO sign in
grants exactly the same access as an OTP sign in for the same account.
"""

import hashlib
import hmac
import json
import urllib.parse
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import RedirectResponse
from redis.exceptions import RedisError
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.core.eligibility import student_eligibility
from app.core.rbac import ROLE_MENTOR, ROLE_STUDENT
from app.core.redis import get_redis
from app.database import get_db
from app.models.student import Student
from app.models.user import User

# Reuse the single role/profile resolver from the OTP login flow so an SSO sign
# in and an OTP sign in can never disagree about a user's role or profile id.
from app.routers.auth import _login_identity, _lookup_role
from app.services import session_service, sso_service


router = APIRouter(
    prefix="/auth/sso",
    tags=["Authentication"],
)

# Authorization state lives in Redis for this long and works exactly once.
STATE_TTL_SECONDS = 600
FRONTEND_FALLBACK_URL = "http://localhost:3000"
CALLBACK_PATH = "/login/sso"
# Ties a flow to the browser that started it. Without it anyone could run a sign-in up to
# the provider's redirect and have another person's browser finish it (login CSRF).
STATE_COOKIE_NAME = "cwie_sso_state"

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


def _state_key(state: str) -> str:
    return f"sso:state:{state}"


def _digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def _state_cookie_args() -> Dict[str, Any]:
    return {
        "path": "/auth/sso",
        "domain": settings.COOKIE_DOMAIN,
        "secure": settings.COOKIE_SECURE,
        # Never Strict: the provider's redirect back is a cross-site top-level GET. "none" only
        # when the screens are on another site, where a Lax cookie is not stored at all.
        "samesite": "none" if settings.COOKIE_SAMESITE == "none" else "lax",
        "httponly": True,
    }


async def _store_state(state: str, verifier: str, nonce: str, browser: str) -> None:
    redis = await get_redis()
    if redis is None:
        raise RedisError("redis is not connected")
    await redis.setex(
        _state_key(state),
        STATE_TTL_SECONDS,
        json.dumps({"verifier": verifier, "nonce": nonce, "browser": _digest(browser)}),
    )


async def _consume_state(state: Optional[str]) -> Optional[Dict[str, str]]:
    """Read and delete the state record in one step (single use, R11)."""
    if not state:
        return None
    redis = await get_redis()
    if redis is None:
        raise RedisError("redis is not connected")
    raw = await redis.getdel(_state_key(state))
    if raw is None:
        return None
    try:
        record = json.loads(raw)
    except ValueError:
        return None
    if not isinstance(record, dict) or not all(record.get(k) for k in ("verifier", "nonce", "browser")):
        return None
    return record


def _redirect_with_error(code: str) -> RedirectResponse:
    """Send the browser back to the SPA with a code it can translate."""
    params = urllib.parse.urlencode({"error": code})
    return RedirectResponse(
        url=f"{_frontend_url()}{CALLBACK_PATH}#{params}",
        status_code=status.HTTP_302_FOUND,
    )


def _match_user(db: Session, user_info: Dict[str, Any]) -> Optional[User]:
    """Find the CWIE account of a signed-in person (R11). SSO never creates one.

    Order: the stored ``sso_person_key``; a student's ``stu_code``; the ICIT
    username / e-mail on an allowed domain (personnel). The first successful
    match stores the person key; an account already bound to a *different*
    key is refused, because it was reached by a weaker identifier.
    """
    key = sso_service.person_key(user_info)
    user: Optional[User] = None

    if key:
        user = db.query(User).filter(User.sso_person_key == key).first()

    if user is None:
        code = sso_service.student_code(user_info)
        if code:
            student = (
                db.query(Student)
                .filter(Student.student_id == code, Student.user_id.isnot(None))
                .first()
            )
            if student is not None:
                user = db.get(User, student.user_id)

    if user is None:
        for candidate in sso_service.candidate_emails(user_info):
            user = (
                db.query(User)
                .filter(func.lower(User.email) == candidate.lower())
                .first()
            )
            if user is not None:
                break

    if user is None or not user.is_active:
        return None

    if key:
        if user.sso_person_key is None:
            user.sso_person_key = key
            try:
                db.commit()
            except IntegrityError:
                db.rollback()
                return None
        elif user.sso_person_key != key:
            return None
    return user


@router.get("/status")
def sso_status() -> Dict[str, Any]:
    """Report whether SSO can be used, without exposing any credentials."""
    return {
        "enabled": sso_service.is_enabled(),
        "missing": sso_service.missing_configuration(),
    }


@router.get("/authorize")
async def sso_authorize(response: Response) -> Dict[str, Any]:
    """
    Return the KMUTNB ICIT SSO URL the browser must navigate to.

    Each call makes a fresh ``state``, ``nonce`` and PKCE verifier; the
    verifier never leaves the server (it is kept in Redis for 10 minutes).
    A cookie marks this browser, and only it can finish the sign-in.
    A 503 with a stable ``detail`` value is returned while the client
    id/secret are not configured, so the login card can explain the situation
    instead of spinning forever.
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

    state = sso_service.new_state()
    nonce = sso_service.new_nonce()
    verifier = sso_service.new_code_verifier()
    browser = sso_service.new_state()
    try:
        await _store_state(state, verifier, nonce, browser)
    except RedisError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=session_service.AUTH_UNAVAILABLE_MESSAGE,
        ) from None

    response.set_cookie(
        STATE_COOKIE_NAME, browser, max_age=STATE_TTL_SECONDS, **_state_cookie_args()
    )
    return {
        "enabled": True,
        "authorization_url": sso_service.authorization_url(
            state, nonce, sso_service.pkce_challenge(verifier)
        ),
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

    if sso_service.missing_configuration():
        return _redirect_with_error("sso_not_configured")

    # The state is consumed before anything else, so a replayed or forged
    # callback fails here and the code is never exchanged.
    try:
        record = await _consume_state(state)
    except RedisError:
        return _redirect_with_error("sso_unavailable")
    sent = request.cookies.get(STATE_COOKIE_NAME)
    if record is None or not sent or not hmac.compare_digest(_digest(sent), str(record["browser"])):
        return _redirect_with_error("invalid_state")

    # This browser's flow ends here, however it ends. A refused callback above leaves the
    # cookie alone: it may belong to a flow still open in another tab.
    response = await _finish_sign_in(request, db, code, record)
    response.delete_cookie(STATE_COOKIE_NAME, **_state_cookie_args())
    return response


async def _finish_sign_in(
    request: Request, db: Session, code: str, record: Dict[str, str]
) -> RedirectResponse:
    """Exchange the code of a checked callback and start the session."""
    try:
        # Blocking HTTP calls: keep them off the event loop.
        token_response = await run_in_threadpool(
            sso_service.exchange_code_for_token, code, record["verifier"]
        )
        raw_id_token = token_response.get("id_token")
        user_info = await run_in_threadpool(
            sso_service.fetch_user_info, token_response["access_token"]
        )
    except sso_service.SSOError:
        return _redirect_with_error("sso_unavailable")
    except Exception:
        # Defensive: an unexpected failure must still land the user on a page
        # that explains what happened instead of a raw API error page.
        return _redirect_with_error("unknown")

    if raw_id_token:
        try:
            claims = await run_in_threadpool(
                sso_service.verify_id_token, raw_id_token, record["nonce"]
            )
        except sso_service.SSOError:
            return _redirect_with_error("invalid_response")
        # The id_token and the profile must describe the same person.
        offered = sso_service.subjects(user_info)
        if offered and str(claims.get("sub") or "") not in offered:
            return _redirect_with_error("invalid_response")
    elif settings.SSO_REQUIRE_ID_TOKEN:
        return _redirect_with_error("invalid_response")

    user = await run_in_threadpool(_match_user, db, user_info)
    if user is None:
        return _redirect_with_error("no_account")
    identity = await run_in_threadpool(_lookup_role, user.email, db)
    if identity is None:
        return _redirect_with_error("no_account")
    role, profile_id = identity
    if role == ROLE_MENTOR:
        # R11: mentors are external and sign in with e-mail OTP only.
        return _redirect_with_error("no_account")
    email = user.email.lower()
    if role == ROLE_STUDENT and await run_in_threadpool(student_eligibility, db, email) == "pending":
        return _redirect_with_error("registration_pending")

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
            # TODO(before-production, R23 item 19): the cookies are the session; stop returning the token in the body.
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
