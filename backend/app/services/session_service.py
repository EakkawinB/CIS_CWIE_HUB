"""Server-side sessions (module 2b; CLAUDE.md R13, R17, R23).

A login creates a ``user_sessions`` row (the record) and a Redis idle key
(the fast check). The signed token carries the row's ``jti``. A request is
accepted while: the signature and absolute expiry hold, the session is not
revoked, and the idle key is still alive (it is renewed on every request).

Redis down means every check answers 503 (fail closed, R23 point 7).
"""

import hashlib
import hmac
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Dict
from uuid import UUID, uuid4

from fastapi import HTTPException, Response, status
from redis.exceptions import RedisError
from sqlalchemy.orm import Session

from app.config import settings
from app.core.redis import get_redis
from app.core.security import create_session_token
from app.models.user_session import UserSession

AUTH_UNAVAILABLE_MESSAGE = (
    "ระบบยืนยันตัวตนไม่พร้อมใช้งานชั่วคราว กรุณาลองใหม่ภายหลัง"
)
INVALID_SESSION_MESSAGE = "Invalid or expired token"


@dataclass(frozen=True)
class IssuedSession:
    token: str
    csrf_token: str
    jti: str
    session_id: UUID
    expires_at: datetime


def idle_key(jti: str) -> str:
    return f"session:idle:{jti}"


def revoked_key(jti: str) -> str:
    return f"session:revoked:{jti}"


def csrf_token_for(jti: str) -> str:
    """CSRF value bound to one session: HMAC(SECRET_KEY, jti).

    The page copies it from the readable cookie into ``X-CSRF-Token``. An
    attacker who can plant a cookie still cannot forge a value that matches
    the victim's session.
    """
    return hmac.new(
        settings.SECRET_KEY.encode("utf-8"),
        b"csrf:" + jti.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def _unavailable() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail=AUTH_UNAVAILABLE_MESSAGE,
    )


def _invalid() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=INVALID_SESSION_MESSAGE,
        headers={"WWW-Authenticate": "Bearer"},
    )


async def _redis():
    client = await get_redis()
    if client is None:
        raise _unavailable()
    return client


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


async def issue_session(
    db: Session,
    *,
    user_id: UUID,
    profile_id: str,
    email: str,
    role: str,
    login_method: str,
    ip: str | None,
    user_agent: str | None,
    expires_at: datetime | None = None,
) -> IssuedSession:
    """Record a login and return the signed token with its CSRF value.

    ``expires_at`` is only passed by a role switch, which keeps the original
    absolute limit.
    """
    now = datetime.now(timezone.utc)
    expires_at = expires_at or now + timedelta(
        seconds=settings.SESSION_ABSOLUTE_SECONDS
    )
    jti = secrets.token_urlsafe(32)
    session_id = uuid4()
    db.add(
        UserSession(
            session_id=session_id,
            user_id=user_id,
            token_id=jti,
            login_method=login_method,
            active_role=role,
            ip=(ip or None) and ip[:45],
            user_agent=(user_agent or None) and user_agent[:512],
            created_at=now,
            expires_at=expires_at,
        )
    )
    db.flush()
    try:
        redis = await _redis()
        await redis.setex(idle_key(jti), settings.SESSION_IDLE_SECONDS, "1")
    except HTTPException:
        db.rollback()
        raise
    except RedisError:
        db.rollback()
        raise _unavailable() from None
    db.commit()

    token = create_session_token(
        profile_id=profile_id,
        email=email,
        role=role,
        jti=jti,
        session_id=str(session_id),
        expires_at=expires_at,
    )
    return IssuedSession(
        token=token,
        csrf_token=csrf_token_for(jti),
        jti=jti,
        session_id=session_id,
        expires_at=expires_at,
    )


async def check_session(payload: Dict[str, Any]) -> None:
    """Raise 401 / 503 unless the token's session is still alive.

    Tokens without ``jti`` were issued before module 2b; they cannot be
    revoked and are accepted only while ``AUTH_LEGACY_TOKENS_ENABLED``.
    """
    jti = payload.get("jti")
    if not jti:
        if settings.AUTH_LEGACY_TOKENS_ENABLED:
            return
        raise _invalid()
    try:
        redis = await _redis()
        if await redis.get(revoked_key(jti)) is not None:
            raise _invalid()
        if await redis.get(idle_key(jti)) is None:
            raise _invalid()
        await redis.expire(idle_key(jti), settings.SESSION_IDLE_SECONDS)
    except RedisError:
        raise _unavailable() from None


async def _revoke_in_redis(redis, jti: str, expires_at: datetime | None) -> None:
    if expires_at is None:
        remaining = settings.SESSION_ABSOLUTE_SECONDS
    else:
        remaining = int((_aware(expires_at) - datetime.now(timezone.utc)).total_seconds())
    await redis.setex(revoked_key(jti), max(remaining, 1), "1")
    await redis.delete(idle_key(jti))


async def revoke_session(db: Session, jti: str) -> bool:
    """Revoke one session. Redis first, so a Redis failure leaves it unrevoked.

    Returns True when a live session row was revoked.
    """
    row = db.query(UserSession).filter(UserSession.token_id == jti).first()
    try:
        await _revoke_in_redis(await _redis(), jti, row.expires_at if row else None)
    except RedisError:
        raise _unavailable() from None
    if row is None or row.revoked_at is not None:
        return False
    row.revoked_at = datetime.now(timezone.utc)
    db.commit()
    return True


async def revoke_user_sessions(db: Session, user_id: UUID) -> int:
    """Revoke every live session of one user (Admin force logout)."""
    now = datetime.now(timezone.utc)
    rows = (
        db.query(UserSession)
        .filter(
            UserSession.user_id == user_id,
            UserSession.revoked_at.is_(None),
            UserSession.expires_at > now,
        )
        .all()
    )
    try:
        redis = await _redis()
        for row in rows:
            await _revoke_in_redis(redis, row.token_id, row.expires_at)
    except RedisError:
        raise _unavailable() from None
    for row in rows:
        row.revoked_at = now
    db.commit()
    return len(rows)


def _cookie_args() -> dict:
    return {
        "path": "/",
        "domain": settings.COOKIE_DOMAIN,
        "secure": settings.COOKIE_SECURE,
        "samesite": settings.COOKIE_SAMESITE,
    }


def set_session_cookies(response: Response, issued: IssuedSession) -> None:
    max_age = max(
        int((_aware(issued.expires_at) - datetime.now(timezone.utc)).total_seconds()),
        1,
    )
    response.set_cookie(
        settings.SESSION_COOKIE_NAME,
        issued.token,
        max_age=max_age,
        httponly=True,
        **_cookie_args(),
    )
    response.set_cookie(
        settings.CSRF_COOKIE_NAME,
        issued.csrf_token,
        max_age=max_age,
        httponly=False,
        **_cookie_args(),
    )


def clear_session_cookies(response: Response) -> None:
    response.delete_cookie(
        settings.SESSION_COOKIE_NAME, httponly=True, **_cookie_args()
    )
    response.delete_cookie(
        settings.CSRF_COOKIE_NAME, httponly=False, **_cookie_args()
    )
