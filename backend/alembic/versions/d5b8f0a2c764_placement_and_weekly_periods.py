"""weekly periods, cancelled placements and the diary deadline setting

Revision ID: d5b8f0a2c764
Revises: c4a7e9b1d253
Create Date: 2026-12-28 00:00:00.000000

Module 4, step 4d (R7, R10, R35). Written with Night's approval (2026-12-28); NOT
applied anywhere but a throwaway database until Night approves the run.

Only adds or widens: code older than 4d keeps working on the upgraded schema.
Downgrade stops while a cancelled placement exists, because the old rules cannot
hold one; it drops ``weekly_periods``, which the app can generate again.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "d5b8f0a2c764"
down_revision: Union[str, Sequence[str], None] = "c4a7e9b1d253"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


OPEN_STATES = "status = 'placed' AND closed_at IS NULL AND closed_by_staff_id IS NULL"
ENDED = "closed_at IS NOT NULL AND closed_by_staff_id IS NOT NULL"


def _internship_rules(statuses: str, ended: str) -> None:
    op.create_check_constraint("ck_internships_status", "internships", f"status IN ({statuses})")
    op.create_check_constraint(
        "ck_internships_closure_metadata", "internships", f"({OPEN_STATES}) OR (status {ended} AND {ENDED})"
    )


def upgrade() -> None:
    op.create_table(
        "weekly_periods",
        sa.Column("period_id", postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("internship_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("week_no", sa.Integer(), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=False),
        sa.Column("student_deadline_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("internship_id", "week_no", name="uq_weekly_periods_internship_week"),
        sa.CheckConstraint("week_no >= 1", name="ck_weekly_periods_week_no"),
        sa.CheckConstraint("end_date >= start_date", name="ck_weekly_periods_date_range"),
        sa.ForeignKeyConstraint(["internship_id"], ["internships.internship_id"],
                                name="weekly_periods_internship_id_fkey"),
    )
    # Reached only through the backend, like every other table.
    op.execute("ALTER TABLE weekly_periods ENABLE ROW LEVEL SECURITY")

    op.add_column("internships", sa.Column("cancel_reason", sa.Text()))
    op.drop_constraint("ck_internships_status", "internships", type_="check")
    op.drop_constraint("ck_internships_closure_metadata", "internships", type_="check")
    _internship_rules("'placed', 'closed', 'cancelled'", "IN ('closed', 'cancelled')")
    op.create_check_constraint(
        "ck_internships_cancel_reason", "internships", "status <> 'cancelled' OR cancel_reason IS NOT NULL"
    )
    # One placement per student row (one per academic year); a cancelled one does not count.
    op.drop_constraint("uq_internships_student_id", "internships", type_="unique")
    op.create_index(
        "uq_internships_one_active_per_student", "internships", ["student_id"],
        unique=True, postgresql_where=sa.text("status <> 'cancelled'"),
    )
    op.create_index("ix_internships_student_id", "internships", ["student_id"])
    op.create_index("ix_internships_position_id", "internships", ["position_id"])

    op.add_column(
        "cwie_settings",
        sa.Column("diary_deadline_days", sa.Integer(), nullable=False, server_default="1"),
    )
    op.create_check_constraint(
        "ck_cwie_settings_diary_deadline_days", "cwie_settings", "diary_deadline_days >= 0"
    )


def downgrade() -> None:
    op.execute(
        "DO $$ BEGIN IF EXISTS (SELECT 1 FROM internships WHERE status = 'cancelled') THEN "
        "RAISE EXCEPTION 'cancelled placements exist; the schema before d5b8f0a2c764 cannot hold them'; "
        "END IF; END $$"
    )
    op.drop_constraint("ck_cwie_settings_diary_deadline_days", "cwie_settings", type_="check")
    op.drop_column("cwie_settings", "diary_deadline_days")

    op.drop_index("ix_internships_position_id", "internships")
    op.drop_index("ix_internships_student_id", "internships")
    op.drop_index("uq_internships_one_active_per_student", "internships")
    op.create_unique_constraint("uq_internships_student_id", "internships", ["student_id"])
    op.drop_constraint("ck_internships_cancel_reason", "internships", type_="check")
    op.drop_constraint("ck_internships_status", "internships", type_="check")
    op.drop_constraint("ck_internships_closure_metadata", "internships", type_="check")
    _internship_rules("'placed', 'closed'", "= 'closed'")
    op.drop_column("internships", "cancel_reason")

    op.drop_table("weekly_periods")
