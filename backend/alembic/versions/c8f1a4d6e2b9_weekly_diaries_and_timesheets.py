"""weekly diaries and timesheets tied to the placement's weeks; due on Sunday

Revision ID: c8f1a4d6e2b9
Revises: a9d3f6b1c742
Create Date: 2026-12-28 00:00:00.000000

Module 6 (R4, R10, R12, R39). Written with Night's approval (2026-12-28);
running it on CIS_CWIE Hub needs its own approval.

The old typed dates, typed totals and statuses are dropped. Upgrade and
downgrade both stop while either table holds rows.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "c8f1a4d6e2b9"
down_revision: Union[str, Sequence[str], None] = "a9d3f6b1c742"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TABLES = ("weekly_diaries", "timesheets")
# The Sunday that ends a period's week, also when the period is cut short.
SUNDAY = "(end_date + (7 - EXTRACT(ISODOW FROM end_date))::int)"


def _due(days: int) -> str:
    return f"((({SUNDAY} + {days}) + TIME '23:59') AT TIME ZONE 'Asia/Bangkok')"


def _refuse_if_used(direction: str) -> None:
    op.execute(
        "DO $$ BEGIN IF EXISTS (SELECT 1 FROM weekly_diaries) OR EXISTS (SELECT 1 FROM timesheets) THEN "
        f"RAISE EXCEPTION 'c8f1a4d6e2b9 cannot be {direction}: there are diaries or timesheets "
        "the other schema cannot hold'; END IF; END $$"
    )


def _move_deadline(old: int, new: int) -> None:
    """Weeks already planned keep step with the setting; hand-changed deadlines are left alone."""
    op.execute(f"UPDATE weekly_periods SET student_deadline_at = {_due(new)} WHERE student_deadline_at = {_due(old)}")
    op.execute(f"UPDATE cwie_settings SET diary_deadline_days = {new} WHERE diary_deadline_days = {old}")


def _add_week(table: str) -> None:
    op.add_column(table, sa.Column("period_id", postgresql.UUID(as_uuid=True), nullable=False))
    op.create_foreign_key(f"{table}_period_id_fkey", table, "weekly_periods", ["period_id"], ["period_id"])
    op.create_unique_constraint(f"uq_{table}_period", table, ["period_id"])
    op.add_column(table, sa.Column("submitted_at", sa.DateTime(timezone=True)))
    # The dropped unique pair was also the index on the placement (R9).
    op.create_index(f"ix_{table}_internship_id", table, ["internship_id"])


def upgrade() -> None:
    _refuse_if_used("upgraded")
    for table in TABLES:
        op.drop_constraint(f"ck_{table}_status", table, type_="check")
        op.drop_constraint(f"ck_{table}_total_hours", table, type_="check")
        op.drop_constraint(f"ck_{table}_week_range", table, type_="check")
        op.drop_constraint(f"uq_{table}_internship_week", table, type_="unique")
        for column in ("week_start_date", "week_end_date", "total_hours"):
            op.drop_column(table, column)
        _add_week(table)
        op.alter_column(table, "status", server_default="draft")

    op.drop_constraint("ck_weekly_diaries_work_content", "weekly_diaries", type_="check")
    op.alter_column("weekly_diaries", "work_content", server_default="")
    op.create_check_constraint("ck_weekly_diaries_status", "weekly_diaries",
                               "status IN ('draft', 'submitted', 'acknowledged', 'returned')")
    op.create_check_constraint("ck_weekly_diaries_work_content", "weekly_diaries",
                               "status = 'draft' OR length(trim(work_content)) > 0")
    op.create_check_constraint("ck_weekly_diaries_sent", "weekly_diaries",
                               "status = 'draft' OR submitted_at IS NOT NULL")

    op.drop_column("timesheets", "description")
    op.add_column("timesheets", sa.Column("file_path", sa.String(500), nullable=False))
    op.add_column("timesheets", sa.Column("reported_hours", sa.Numeric(5, 2)))
    op.add_column("timesheets", sa.Column("approved_hours", sa.Numeric(5, 2)))
    op.create_check_constraint("ck_timesheets_status", "timesheets",
                               "status IN ('draft', 'submitted', 'approved', 'revision_requested')")
    op.create_check_constraint("ck_timesheets_reported_hours", "timesheets",
                               "reported_hours >= 0 AND reported_hours <= 168")
    op.create_check_constraint("ck_timesheets_approved_hours", "timesheets",
                               "approved_hours >= 0 AND approved_hours <= 168")
    op.create_check_constraint("ck_timesheets_sent", "timesheets",
                               "status = 'draft' OR (submitted_at IS NOT NULL AND reported_hours IS NOT NULL)")
    op.create_check_constraint("ck_timesheets_confirmed", "timesheets",
                               "status <> 'approved' OR approved_hours IS NOT NULL")

    op.add_column("cwie_settings", sa.Column("min_total_hours", sa.Integer()))
    op.create_check_constraint("ck_cwie_settings_min_total_hours", "cwie_settings", "min_total_hours >= 0")
    op.alter_column("cwie_settings", "diary_deadline_days", server_default="0")
    _move_deadline(1, 0)


def downgrade() -> None:
    _refuse_if_used("downgraded")
    op.execute(
        "DO $$ BEGIN IF EXISTS (SELECT 1 FROM cwie_settings WHERE min_total_hours IS NOT NULL) THEN "
        "RAISE EXCEPTION 'c8f1a4d6e2b9 cannot be downgraded: minimum hours are set'; END IF; END $$"
    )
    _move_deadline(0, 1)
    op.alter_column("cwie_settings", "diary_deadline_days", server_default="1")
    op.drop_constraint("ck_cwie_settings_min_total_hours", "cwie_settings", type_="check")
    op.drop_column("cwie_settings", "min_total_hours")

    for name in ("status", "reported_hours", "approved_hours", "sent", "confirmed"):
        op.drop_constraint(f"ck_timesheets_{name}", "timesheets", type_="check")
    for column in ("file_path", "reported_hours", "approved_hours"):
        op.drop_column("timesheets", column)
    op.add_column("timesheets", sa.Column("description", sa.Text()))
    for name in ("status", "work_content", "sent"):
        op.drop_constraint(f"ck_weekly_diaries_{name}", "weekly_diaries", type_="check")
    op.alter_column("weekly_diaries", "work_content", server_default=None)
    op.create_check_constraint("ck_weekly_diaries_work_content", "weekly_diaries", "length(trim(work_content)) > 0")

    for table in TABLES:
        op.drop_index(f"ix_{table}_internship_id", table_name=table)
        op.drop_column(table, "submitted_at")
        # Dropping the column drops its foreign key and unique constraint.
        op.drop_column(table, "period_id")
        op.add_column(table, sa.Column("week_start_date", sa.Date(), nullable=False))
        op.add_column(table, sa.Column("week_end_date", sa.Date(), nullable=False))
        op.add_column(table, sa.Column("total_hours", sa.Numeric(5, 2), nullable=False))
        op.alter_column(table, "status", server_default="pending")
        op.create_check_constraint(f"ck_{table}_status", table, "status IN ('pending', 'approved', 'rejected')")
        op.create_check_constraint(f"ck_{table}_total_hours", table, "total_hours > 0 AND total_hours <= 168")
        op.create_check_constraint(f"ck_{table}_week_range", table, "week_end_date >= week_start_date")
        op.create_unique_constraint(f"uq_{table}_internship_week", table, ["internship_id", "week_start_date"])
