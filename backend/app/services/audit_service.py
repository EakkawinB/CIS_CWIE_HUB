"""Fail-open audit trail writes.

Every important action calls :func:`record_audit`. The write is deliberately
non-blocking for the request: if the audit insert fails, the service rolls the
audit transaction back, logs the error, and lets the already-committed action
succeed. ``details`` is recursively sanitized; credentials, OTP values,
tokens, and similar keys are never stored.
"""

from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from fastapi import Request
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.rbac import normalize_role
from app.models.audit_log import AuditLog
from app.models.user import User

import logging


logger = logging.getLogger(__name__)

_SENSITIVE_KEYS = {
    "password",
    "passwd",
    "otp",
    "otp_code",
    "token",
    "access_token",
    "refresh_token",
    "secret",
    "api_key",
    "authorization",
    "credential",
    "credentials",
}


def _sanitize(value):
    if isinstance(value, dict):
        return {
            str(key): _sanitize(item)
            for key, item in value.items()
            if str(key).lower() not in _SENSITIVE_KEYS
        }
    if isinstance(value, (list, tuple)):
        return [_sanitize(item) for item in value]
    if isinstance(value, (UUID, date, datetime, Decimal)):
        return str(value)
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    return str(value)


def record_audit(
    db: Session,
    current_user: dict | None,
    request: Request | None,
    action_code: str,
    target_type: str | None = None,
    target_id: str | UUID | int | None = None,
    status: str = "success",
    details: dict | None = None,
) -> None:
    """Append one audit row; never raise into the caller."""
    try:
        role = None
        actor_user_id = None
        email = (current_user or {}).get("email")
        role_value = (current_user or {}).get("role")
        if role_value:
            role = normalize_role(role_value) or str(role_value)
        if email:
            actor = (
                db.query(User)
                .filter(func.lower(User.email) == str(email).lower())
                .first()
            )
            if actor is not None:
                actor_user_id = actor.user_id

        client_ip = None
        if request is not None and request.client is not None:
            client_ip = request.client.host

        row = AuditLog(
            actor_user_id=actor_user_id,
            actor_role=(role[:20] if role else None),
            action_code=str(action_code)[:80],
            target_type=(
                str(target_type)[:50]
                if target_type is not None
                else None
            ),
            target_id=(
                str(target_id)[:100]
                if target_id is not None
                else None
            ),
            ip=(client_ip[:45] if client_ip else None),
            status=(status if status in {"success", "failure"} else "success"),
            details=(
                _sanitize(details)
                if details is not None
                else None
            ),
        )
        db.add(row)
        db.commit()
    except Exception:
        db.rollback()
        logger.exception("audit write failed for %s", action_code)
