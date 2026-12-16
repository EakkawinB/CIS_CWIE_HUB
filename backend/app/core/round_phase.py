"""Round phases computed from the real co-op dates (CLAUDE.md R21).

Everything here is a pure function: no database, no clock of its own (the
caller passes ``now``), nothing stored. The phase is worked out again on every
request, so there is no open/close button and nothing to forget to switch.

    upcoming -> registration -> preparing -> in_progress -> wrap_up -> closed

``unconfigured`` means the dates needed to tell the phase are not set yet. It
never blocks anyone: a missing setting must not lock students out.

All days are Asia/Bangkok days (CLAUDE.md, Conventions).
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Iterable, Optional
from uuid import UUID

from fastapi import HTTPException, status

from app.core.rbac import ROLE_ADVISOR, ROLE_MENTOR, ROLE_STUDENT, normalize_role

# Bangkok has no daylight saving, so a fixed +07:00 offset is exact and needs
# no tz database (which a Windows install may not have).
BANGKOK = timezone(timedelta(hours=7), "Asia/Bangkok")

PHASE_UNCONFIGURED = "unconfigured"
PHASE_UPCOMING = "upcoming"
PHASE_REGISTRATION = "registration"
PHASE_PREPARING = "preparing"
PHASE_IN_PROGRESS = "in_progress"
PHASE_WRAP_UP = "wrap_up"
PHASE_CLOSED = "closed"

# R21: in a closed round these roles can only read. Staff and admin keep full access.
READ_ONLY_WHEN_CLOSED = frozenset({ROLE_STUDENT, ROLE_MENTOR, ROLE_ADVISOR})

DEFAULT_WRAP_UP_DAYS = 14


@dataclass(frozen=True)
class RoundDates:
    """The dates of one round, as stored in ``cwie_settings`` (R21)."""

    registration_opens_at: Optional[datetime] = None
    registration_closes_at: Optional[datetime] = None
    coop_starts_on: Optional[date] = None
    coop_ends_on: Optional[date] = None
    wrap_up_days: int = DEFAULT_WRAP_UP_DAYS


@dataclass(frozen=True)
class Extension:
    """One row of ``deadline_extensions``. ``user_id`` None = the whole round."""

    extended_until: date | datetime
    granted_at: datetime
    user_id: Optional[UUID] = None


def _bangkok_day(value: date | datetime) -> date:
    if isinstance(value, datetime):
        if value.tzinfo is None:
            return value.date()  # a naive stored time is already a Bangkok time
        return value.astimezone(BANGKOK).date()
    return value


def _latest(rows: Iterable[Extension]) -> Optional[Extension]:
    rows = list(rows)
    if not rows:
        return None
    return max(rows, key=lambda row: row.granted_at)


def validate_round_dates(dates: RoundDates) -> None:
    """Raise ``ValueError`` when the dates break R21. Missing dates are skipped."""
    if dates.wrap_up_days is None or dates.wrap_up_days < 0:
        raise ValueError("wrap_up_days must be 0 or more")
    opens, closes = dates.registration_opens_at, dates.registration_closes_at
    if opens is not None and closes is not None and not opens < closes:
        raise ValueError("registration must open before it closes")
    if closes is not None and dates.coop_starts_on is not None:
        if not _bangkok_day(closes) < dates.coop_starts_on:
            raise ValueError("registration must close before the co-op starts")
    if dates.coop_starts_on is not None and dates.coop_ends_on is not None:
        if not dates.coop_starts_on < dates.coop_ends_on:
            raise ValueError("the co-op must start before it ends")


def wrap_up_last_day(
    dates: RoundDates,
    extensions: Iterable[Extension] = (),
    user_id: Optional[UUID] = None,
) -> Optional[date]:
    """Last day this person may still send outstanding items.

    Normal end = ``coop_ends_on + wrap_up_days``. The latest whole-round row
    replaces it (but an extension never ends the round earlier than the normal
    end). A per-person row lifts that person to the later of their own date and
    the round's end. Returns None when ``coop_ends_on`` is not set.
    """
    if dates.coop_ends_on is None:
        return None
    extensions = list(extensions)
    last = dates.coop_ends_on + timedelta(days=dates.wrap_up_days)
    whole = _latest(row for row in extensions if row.user_id is None)
    if whole is not None:
        last = max(last, _bangkok_day(whole.extended_until))
    if user_id is not None:
        own = _latest(row for row in extensions if row.user_id == user_id)
        if own is not None:
            last = max(last, _bangkok_day(own.extended_until))
    return last


def current_phase(
    dates: RoundDates,
    *,
    now: datetime,
    extensions: Iterable[Extension] = (),
    user_id: Optional[UUID] = None,
) -> str:
    """The phase of the round at ``now`` for this person (R21)."""
    if now.tzinfo is None:
        raise ValueError("now must be timezone-aware")
    now = now.astimezone(BANGKOK)
    today = now.date()

    if dates.coop_starts_on is None or dates.coop_ends_on is None:
        return PHASE_UNCONFIGURED

    if today >= dates.coop_starts_on:
        if today <= dates.coop_ends_on:
            return PHASE_IN_PROGRESS
        if today <= wrap_up_last_day(dates, extensions, user_id):
            return PHASE_WRAP_UP
        return PHASE_CLOSED

    opens, closes = dates.registration_opens_at, dates.registration_closes_at
    if opens is None or closes is None:
        return PHASE_UNCONFIGURED
    if now < opens:
        return PHASE_UPCOMING
    if now < closes:
        return PHASE_REGISTRATION
    return PHASE_PREPARING


def wrap_up_days_left(
    dates: RoundDates,
    *,
    now: datetime,
    extensions: Iterable[Extension] = (),
    user_id: Optional[UUID] = None,
) -> Optional[int]:
    """Days left in wrap-up, today included (the last day shows 1). None outside wrap-up."""
    extensions = list(extensions)
    if current_phase(dates, now=now, extensions=extensions, user_id=user_id) != PHASE_WRAP_UP:
        return None
    last = wrap_up_last_day(dates, extensions, user_id)
    return (last - now.astimezone(BANGKOK).date()).days + 1


def is_read_only(phase: str, role: Optional[str]) -> bool:
    """True when ``role`` may not write in ``phase``.

    Only ``closed`` blocks, and only student / mentor / advisor. An unknown role
    is treated as read-only in a closed round (fail closed).
    """
    if phase != PHASE_CLOSED:
        return False
    normalized = normalize_role(role)
    return normalized is None or normalized in READ_ONLY_WHEN_CLOSED


def ensure_writable(phase: str, role: Optional[str]) -> None:
    """Raise a clear 403 when the round is closed for this role (R21)."""
    if is_read_only(phase, role):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "round_closed",
                "message": "This round is closed and read-only. You can still view and download your data.",
            },
        )


def ensure_round_writable(
    dates: RoundDates,
    *,
    role: Optional[str],
    now: Optional[datetime] = None,
    extensions: Iterable[Extension] = (),
    user_id: Optional[UUID] = None,
) -> None:
    """Work out the phase for this person and refuse the write if it is closed."""
    when = now if now is not None else datetime.now(BANGKOK)
    phase = current_phase(dates, now=when, extensions=extensions, user_id=user_id)
    ensure_writable(phase, role)
