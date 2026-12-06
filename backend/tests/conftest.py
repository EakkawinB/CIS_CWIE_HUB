"""Deterministic test environment.

Tests must not depend on a developer's local ``.env``: a weak SECRET_KEY
would now fail startup validation, and a local Mailpit setting would change
the default-transport assertion.
"""

import os


os.environ["SECRET_KEY"] = "0123456789abcdef0123456789abcdef"
os.environ["EMAIL_TRANSPORT"] = "resend"
