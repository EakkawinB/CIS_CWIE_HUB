"""Create one test admin account in a development database.

Why: the test data has no ``admin`` user, so nobody can sign in as admin
(CLAUDE.md R23, module 2). Accounts are data, not schema, so this is a
separate script and not part of a migration.

Safe by default
---------------
* Without ``--apply`` it only prints what it would do (dry run).
* ``--apply`` refuses to run unless ``APP_ENV=local`` is set in the
  environment (the same switch R11 uses for the dev login).
* It never changes an existing account. If the e-mail already exists it
  reports that and stops.
* It needs migration ``d3f9a2b6c814`` (table ``user_roles``) to be applied.
* It prints the database host and name it would write to, never credentials.

Usage (from ``backend/``)::

    python scripts/seed_dev_admin.py --email you@email.kmutnb.ac.th            # dry run
    $env:APP_ENV = "local"; python scripts/seed_dev_admin.py --email you@email.kmutnb.ac.th --apply

The e-mail must use one of the allowed university domains (R11).
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.core.db_url import get_database_url  # noqa: E402

# R11: allowed domains. Mirrors the config value that module 2d introduces.
ALLOWED_DOMAINS = ("email.kmutnb.ac.th", "kmutnb.ac.th", "sci.kmutnb.ac.th")


def _check_email(email: str) -> str:
    value = email.strip().lower()
    local, _, domain = value.partition("@")
    if not local or domain not in ALLOWED_DOMAINS:
        raise SystemExit(
            f"error: {value!r} is not an allowed university address "
            f"({', '.join(ALLOWED_DOMAINS)})."
        )
    return value


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--email", required=True, help="university e-mail of the test admin")
    parser.add_argument(
        "--apply",
        action="store_true",
        help="write the account (default is a dry run)",
    )
    args = parser.parse_args(argv)
    email = _check_email(args.email)

    url = make_url(get_database_url())
    target = f"{url.host}/{url.database}"
    print(f"database : {target}")
    print(f"e-mail   : {email}")
    print("role     : admin (users.role and user_roles)")

    if args.apply and os.environ.get("APP_ENV") != "local":
        print("refused  : --apply needs APP_ENV=local in the environment.")
        return 2

    engine = create_engine(url)
    with engine.begin() as connection:
        has_roles_table = connection.execute(
            text("SELECT to_regclass('public.user_roles') IS NOT NULL")
        ).scalar()
        if not has_roles_table:
            print("stopped  : table user_roles does not exist; apply migration d3f9a2b6c814 first.")
            return 3

        existing = connection.execute(
            text("SELECT user_id, role FROM users WHERE lower(email) = :email"),
            {"email": email},
        ).first()
        if existing is not None:
            print(f"stopped  : an account with this e-mail already exists (role {existing.role!r}); nothing changed.")
            return 4

        if not args.apply:
            print("dry run  : nothing written. Add --apply (with APP_ENV=local) to create it.")
            return 0

        user_id = connection.execute(
            text(
                "INSERT INTO users (email, role, is_active, status) "
                "VALUES (:email, 'admin', true, 'active') RETURNING user_id"
            ),
            {"email": email},
        ).scalar_one()
        connection.execute(
            text("INSERT INTO user_roles (user_id, role) VALUES (:user_id, 'admin')"),
            {"user_id": user_id},
        )
    print(f"created  : admin {email} (user_id {user_id})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
