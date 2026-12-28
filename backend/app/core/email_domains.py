"""University e-mail domains (CLAUDE.md R11).

Students, advisors, staff and admins must use one of the configured domains;
mentors may use any address. The list is read from ``ALLOWED_EMAIL_DOMAINS``
on every call, so it can be changed by environment without code changes.
"""

from typing import Optional

from app.config import settings


def allowed_domains() -> tuple[str, ...]:
    return tuple(
        part.strip().lower()
        for part in (settings.ALLOWED_EMAIL_DOMAINS or "").split(",")
        if part.strip()
    )


def is_allowed(email: Optional[str]) -> bool:
    """True when the address ends with ``@<allowed domain>`` exactly."""
    value = (email or "").strip().lower()
    local, separator, domain = value.rpartition("@")
    if not separator or not local:
        return False
    return domain in allowed_domains()
