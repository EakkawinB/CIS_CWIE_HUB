"""Deterministic test environment.

Tests must not depend on a developer's local ``.env``: a weak SECRET_KEY
would now fail startup validation, and a local Mailpit setting would change
the default-transport assertion.
"""

import os


# Required Settings fields: a clean clone has no backend/.env, so provide
# deterministic, non-production values. Tests override the DB session and
# never connect to this URL.
os.environ["APP_NAME"] = "CIS CWIE Hub Tests"
os.environ["APP_VERSION"] = "test"
os.environ["DATABASE_URL"] = (
    "postgresql://postgres:postgres@127.0.0.1:5432/cis_cwie_hub_test"
)
os.environ["SECRET_KEY"] = "0123456789abcdef0123456789abcdef"
os.environ["EMAIL_TRANSPORT"] = "resend"
# Tests never send real mail: without this the key in .env would be used.
os.environ["RESEND_API_KEY"] = ""
# Many older tests mint tokens without a jti (create_access_token).
os.environ["AUTH_LEGACY_TOKENS_ENABLED"] = "true"

# Manual smoke scripts skip under pytest unless explicitly enabled.
os.environ.setdefault("CWIE_RUN_SMOKE_TESTS", "0")


import pytest  # noqa: E402


@pytest.fixture(autouse=True)
def _skip_active_account_check(request, monkeypatch):
    """Most tests mint tokens for users that are not seeded in their DB.

    They bypass the per-request is_active lookup unless the test class sets
    ``real_account_check = True`` (see tests/test_active_account.py).
    """
    if getattr(request.cls, "real_account_check", False):
        return
    from app.core import dependencies

    monkeypatch.setattr(dependencies, "_require_active_account", lambda db, payload: None)



@pytest.fixture(autouse=True)
def _skip_approval_gate(request, monkeypatch):
    """Older tests use student accounts without a roster row.

    The R3 gate and the R25 sign-in rule (approved students only) are off for
    them; a class that sets ``real_eligibility_check = True`` runs it
    (see tests/test_registration_gate.py).
    """
    if getattr(request.cls, "real_eligibility_check", False):
        return
    from app.core import dependencies

    from app.core import eligibility

    monkeypatch.setattr(dependencies, "_require_approved_student", lambda db, payload, route: None)
    monkeypatch.setattr(eligibility, "sign_in_refusal", lambda db, email, role: None)
