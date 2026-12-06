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

# Manual smoke scripts skip under pytest unless explicitly enabled.
os.environ.setdefault("CWIE_RUN_SMOKE_TESTS", "0")
