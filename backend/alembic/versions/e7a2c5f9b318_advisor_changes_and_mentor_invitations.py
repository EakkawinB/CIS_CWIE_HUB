"""advisor changes with history, mentor invitations and mentor assignments

Revision ID: e7a2c5f9b318
Revises: d5b8f0a2c764
Create Date: 2026-12-28 00:00:00.000000

Module 4, step 4e (R5, R10, R23 16g, R32, R36). Written and run on CIS_CWIE Hub
with Night's approval (2026-12-28, R37).

Only adds or widens, except that one student may now have several advisor rows
(one of them active): code older than 4e must not run once an advisor has been
changed. Downgrade stops while there are ended advisor rows, invitations,
mentor assignments or invitation sign-ins; it drops the quota and job titles.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "e7a2c5f9b318"
down_revision: Union[str, Sequence[str], None] = "d5b8f0a2c764"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


ASSIGNMENTS = "advisor_student_assignments"


def _uuid(name: str, target: str | None = None, constraint: str | None = None, **kw) -> sa.Column:
    args = [sa.ForeignKey(target, name=constraint)] if target else []
    return sa.Column(name, postgresql.UUID(as_uuid=True), *args, **kw)


def _key(name: str) -> sa.Column:
    return _uuid(name, primary_key=True, server_default=sa.text("gen_random_uuid()"))


def _lifecycle(table: str) -> list[sa.Column]:
    """'active' until ended; an end always says when, by whom and why."""
    return [
        sa.Column("status", sa.String(10), nullable=False, server_default="active"),
        sa.Column("ended_at", sa.DateTime(timezone=True)),
        _uuid("ended_by_staff_id", "staffs.staff_id", f"{table}_ended_by_staff_id_fkey"),
        sa.Column("end_reason", sa.Text()),
    ]


def _lifecycle_rules(table: str) -> list[tuple[str, str]]:
    return [
        (f"ck_{table}_status", "status IN ('active', 'ended')"),
        (
            f"ck_{table}_ended",
            "(status = 'active' AND ended_at IS NULL AND ended_by_staff_id IS NULL AND end_reason IS NULL) OR "
            "(status = 'ended' AND ended_at IS NOT NULL AND ended_by_staff_id IS NOT NULL "
            "AND end_reason IS NOT NULL)",
        ),
    ]


def upgrade() -> None:
    # -- advisors: changing one keeps the old row ------------------------
    for column in _lifecycle(ASSIGNMENTS):
        op.add_column(ASSIGNMENTS, column)
    for name, rule in _lifecycle_rules(ASSIGNMENTS):
        op.create_check_constraint(name, ASSIGNMENTS, rule)
    op.drop_constraint("uq_advisor_student_assignments_student_id", ASSIGNMENTS, type_="unique")
    op.create_index(
        "uq_advisor_student_assignments_active_student", ASSIGNMENTS, ["student_id"],
        unique=True, postgresql_where=sa.text("status = 'active'"),
    )
    op.create_index("ix_advisor_student_assignments_student_id", ASSIGNMENTS, ["student_id"])
    op.create_index("ix_advisor_student_assignments_ended_by_staff_id", ASSIGNMENTS, ["ended_by_staff_id"])

    op.add_column("cwie_settings", sa.Column("advisor_student_quota", sa.Integer()))
    op.create_check_constraint(
        "ck_cwie_settings_advisor_student_quota", "cwie_settings", "advisor_student_quota >= 1"
    )
    op.add_column("mentors", sa.Column("job_title", sa.String(150)))

    # -- mentor invitations ----------------------------------------------
    op.create_table(
        "mentor_invitations",
        _key("invitation_id"),
        _uuid("internship_id", "internships.internship_id", "mentor_invitations_internship_id_fkey",
              nullable=False),
        _uuid("submitted_by", "users.user_id", "mentor_invitations_submitted_by_fkey", nullable=False),
        _uuid("invited_by", "users.user_id", "mentor_invitations_invited_by_fkey"),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("first_name", sa.String(100), nullable=False),
        sa.Column("last_name", sa.String(100), nullable=False),
        sa.Column("job_title", sa.String(150), nullable=False),
        sa.Column("token_hash", sa.String(64)),
        sa.Column("status", sa.String(20), nullable=False, server_default="pending_review"),
        sa.Column("expires_at", sa.DateTime(timezone=True)),
        sa.Column("sent_at", sa.DateTime(timezone=True)),
        sa.Column("accepted_at", sa.DateTime(timezone=True)),
        sa.Column("resend_requested_at", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("token_hash", name="uq_mentor_invitations_token_hash"),
        sa.CheckConstraint(
            "status IN ('pending_review', 'sent', 'accepted', 'expired', 'cancelled')",
            name="ck_mentor_invitations_status",
        ),
        sa.CheckConstraint(
            "status <> 'sent' OR (token_hash IS NOT NULL AND sent_at IS NOT NULL AND expires_at IS NOT NULL)",
            name="ck_mentor_invitations_sent",
        ),
        sa.CheckConstraint(
            "status <> 'accepted' OR accepted_at IS NOT NULL", name="ck_mentor_invitations_accepted"
        ),
    )
    op.create_index(
        "uq_mentor_invitations_open_internship", "mentor_invitations", ["internship_id"],
        unique=True, postgresql_where=sa.text("status IN ('pending_review', 'sent')"),
    )
    for column in ("internship_id", "submitted_by", "invited_by", "status"):
        op.create_index(f"ix_mentor_invitations_{column}", "mentor_invitations", [column])

    # -- mentor assignments ----------------------------------------------
    op.create_table(
        "mentor_assignments",
        _key("assignment_id"),
        _uuid("internship_id", "internships.internship_id", "mentor_assignments_internship_id_fkey",
              nullable=False),
        _uuid("mentor_id", "mentors.mentor_id", "mentor_assignments_mentor_id_fkey", nullable=False),
        _uuid("invitation_id", "mentor_invitations.invitation_id", "mentor_assignments_invitation_id_fkey"),
        sa.Column("assigned_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        *_lifecycle("mentor_assignments"),
        *[sa.CheckConstraint(rule, name=name) for name, rule in _lifecycle_rules("mentor_assignments")],
    )
    op.create_index(
        "uq_mentor_assignments_active_internship", "mentor_assignments", ["internship_id"],
        unique=True, postgresql_where=sa.text("status = 'active'"),
    )
    for column in ("internship_id", "mentor_id", "invitation_id", "ended_by_staff_id"):
        op.create_index(f"ix_mentor_assignments_{column}", "mentor_assignments", [column])

    # Reached only through the backend, like every other table.
    op.execute("ALTER TABLE mentor_invitations ENABLE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE mentor_assignments ENABLE ROW LEVEL SECURITY")

    # -- signing in from the invitation link (R5) ------------------------
    _login_methods("'sso', 'otp', 'dev', 'invitation'")


def _login_methods(methods: str) -> None:
    op.drop_constraint("ck_user_sessions_login_method", "user_sessions", type_="check")
    op.create_check_constraint(
        "ck_user_sessions_login_method", "user_sessions", f"login_method IN ({methods})"
    )


def downgrade() -> None:
    op.execute(
        "DO $$ BEGIN IF EXISTS (SELECT 1 FROM advisor_student_assignments WHERE status = 'ended') "
        "OR EXISTS (SELECT 1 FROM mentor_invitations) OR EXISTS (SELECT 1 FROM mentor_assignments) "
        "OR EXISTS (SELECT 1 FROM user_sessions WHERE login_method = 'invitation') THEN "
        "RAISE EXCEPTION 'e7a2c5f9b318 cannot be downgraded: there are advisor changes, mentor invitations "
        "or invitation sign-ins the older schema cannot hold'; END IF; END $$"
    )
    _login_methods("'sso', 'otp', 'dev'")
    op.drop_table("mentor_assignments")
    op.drop_table("mentor_invitations")
    op.drop_column("mentors", "job_title")
    op.drop_constraint("ck_cwie_settings_advisor_student_quota", "cwie_settings", type_="check")
    op.drop_column("cwie_settings", "advisor_student_quota")

    op.drop_index("ix_advisor_student_assignments_ended_by_staff_id", ASSIGNMENTS)
    op.drop_index("ix_advisor_student_assignments_student_id", ASSIGNMENTS)
    op.drop_index("uq_advisor_student_assignments_active_student", ASSIGNMENTS)
    op.create_unique_constraint("uq_advisor_student_assignments_student_id", ASSIGNMENTS, ["student_id"])
    for name, _ in _lifecycle_rules(ASSIGNMENTS):
        op.drop_constraint(name, ASSIGNMENTS, type_="check")
    for column in ("end_reason", "ended_by_staff_id", "ended_at", "status"):
        op.drop_column(ASSIGNMENTS, column)
