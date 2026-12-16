"""add user_roles, user_sessions and users.sso_person_key

Revision ID: d3f9a2b6c814
Revises: a4c8e1d7f205
Create Date: 2026-12-16 00:00:00.000000

Module 2a (docs/superpowers/plans/2026-12-16-module-2-auth.md, CLAUDE.md R23).

* ``user_roles``: one row per (user, role). Advisor / staff / admin may be
  combined; a student or a mentor holds exactly one role (R12). The rule is
  enforced by a deferred constraint trigger so a role change can swap rows
  inside one transaction.
* ``user_sessions``: login history, one row per issued token (R17).
* ``users.sso_person_key``: the ICIT person key, stored after the first SSO
  login and used for matching afterwards (R11).

Expand only: ``users.role`` stays (NOT NULL) and is backfilled into
``user_roles``; dropping it is a later, separately approved migration (R13).
The backfill trims whitespace including newlines, so the test row
``'student\\n'`` is cleaned in ``users.role`` as well. An unknown role makes the
INSERT fail on the CHECK constraint and the whole migration rolls back.

Reversible: ``downgrade`` drops what this revision added. Multi-role data and
session history are lost on the way back; ``users.role`` still holds each
person's original role.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d3f9a2b6c814"
down_revision: Union[str, Sequence[str], None] = "a4c8e1d7f205"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


_UPGRADE = (
    r"""
    CREATE TABLE user_roles (
        user_role_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id      uuid NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
        role         varchar(20) NOT NULL,
        created_at   timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ck_user_roles_role
            CHECK (role IN ('student', 'advisor', 'mentor', 'staff', 'admin')),
        CONSTRAINT uq_user_roles_user_role UNIQUE (user_id, role)
    )
    """,
    "CREATE INDEX ix_user_roles_role ON user_roles (role)",
    r"""
    INSERT INTO user_roles (user_id, role)
    SELECT user_id,
           CASE lower(btrim(role, E' \t\r\n'))
                WHEN 'teacher' THEN 'advisor'
                WHEN 'adviser' THEN 'advisor'
                ELSE lower(btrim(role, E' \t\r\n'))
           END
    FROM users
    ON CONFLICT (user_id, role) DO NOTHING
    """,
    """
    UPDATE users u
    SET role = r.role
    FROM user_roles r
    WHERE r.user_id = u.user_id AND u.role <> r.role
    """,
    r"""
    CREATE FUNCTION fn_user_roles_exclusive() RETURNS trigger AS $$
    BEGIN
        IF EXISTS (
            SELECT 1
            FROM user_roles r
            WHERE r.user_id = NEW.user_id
            GROUP BY r.user_id
            HAVING count(*) > 1 AND bool_or(r.role IN ('student', 'mentor'))
        ) THEN
            RAISE EXCEPTION
                'a student or mentor account can hold only one role (user %)',
                NEW.user_id
                USING ERRCODE = 'check_violation';
        END IF;
        RETURN NULL;
    END;
    $$ LANGUAGE plpgsql
    """,
    """
    CREATE CONSTRAINT TRIGGER trg_user_roles_exclusive
        AFTER INSERT OR UPDATE ON user_roles
        DEFERRABLE INITIALLY DEFERRED
        FOR EACH ROW EXECUTE FUNCTION fn_user_roles_exclusive()
    """,
    """
    CREATE TABLE user_sessions (
        session_id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id      uuid NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
        token_id     varchar(64) NOT NULL,
        login_method varchar(10) NOT NULL,
        active_role  varchar(20) NOT NULL,
        ip           varchar(45),
        user_agent   varchar(512),
        created_at   timestamptz NOT NULL DEFAULT now(),
        expires_at   timestamptz NOT NULL,
        revoked_at   timestamptz,
        CONSTRAINT uq_user_sessions_token_id UNIQUE (token_id),
        CONSTRAINT ck_user_sessions_login_method
            CHECK (login_method IN ('sso', 'otp', 'dev')),
        CONSTRAINT ck_user_sessions_active_role
            CHECK (active_role IN ('student', 'advisor', 'mentor', 'staff', 'admin')),
        CONSTRAINT ck_user_sessions_expiry CHECK (expires_at > created_at)
    )
    """,
    "CREATE INDEX ix_user_sessions_user_created ON user_sessions (user_id, created_at DESC)",
    "CREATE INDEX ix_user_sessions_created_at ON user_sessions (created_at)",
    "ALTER TABLE users ADD COLUMN sso_person_key varchar(128)",
    "ALTER TABLE users ADD CONSTRAINT uq_users_sso_person_key UNIQUE (sso_person_key)",
)

_DOWNGRADE = (
    "ALTER TABLE users DROP CONSTRAINT uq_users_sso_person_key",
    "ALTER TABLE users DROP COLUMN sso_person_key",
    "DROP TABLE user_sessions",
    "DROP TRIGGER trg_user_roles_exclusive ON user_roles",
    "DROP FUNCTION fn_user_roles_exclusive()",
    "DROP TABLE user_roles",
)


def upgrade() -> None:
    for statement in _UPGRADE:
        op.execute(sa.text(statement))


def downgrade() -> None:
    for statement in _DOWNGRADE:
        op.execute(sa.text(statement))
