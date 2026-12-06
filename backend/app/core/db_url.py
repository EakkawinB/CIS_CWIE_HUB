"""Resolve DATABASE_URL without importing app settings.

Alembic must run in CI with only DATABASE_URL set. Importing ``app.config``
would trigger the SECRET_KEY validator and fail before migrations start, so
this module reads the environment first and falls back to backend/.env.
"""

import os
from pathlib import Path

from dotenv import dotenv_values


BACKEND_DIR = Path(__file__).resolve().parent.parent.parent


def get_database_url() -> str:
    url = os.environ.get("DATABASE_URL")
    if url:
        return url

    values = dotenv_values(BACKEND_DIR / ".env")
    url = values.get("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is not configured")
    return url
