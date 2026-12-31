"""co-op visits become two rounds per placement, with a report and attachments

Revision ID: f4b9c2e7a1d8
Revises: c8f1a4d6e2b9
Create Date: 2026-12-31 00:00:00.000000

Module 7 (R10, R12, R40). Written with Night's approval (2026-12-31);
running it on CIS_CWIE Hub needs its own approval.

The old visitor, date and summary columns are dropped. Upgrade stops while
coop_visits holds rows; downgrade also stops while a round window is set.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "f4b9c2e7a1d8"
down_revision: Union[str, Sequence[str], None] = "c8f1a4d6e2b9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

WINDOWS = ("visit_round1", "visit_round2")
NEW_COLUMNS = (
    "round_no", "visit_at", "location", "outside_window_reason", "acknowledged_at", "reschedule_reason",
    "reschedule_requested_at", "reschedule_answered_at", "cancel_reason", "findings", "mentor_notes",
    "student_progress", "submitted_at", "report_author_id",
)


def _refuse(direction: str, condition: str, why: str) -> None:
    op.execute(
        f"DO $$ BEGIN IF EXISTS ({condition}) THEN "
        f"RAISE EXCEPTION 'f4b9c2e7a1d8 cannot be {direction}: {why}'; END IF; END $$"
    )


def _when(name: str) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True))


def upgrade() -> None:
    _refuse("upgraded", "SELECT 1 FROM coop_visits", "there are visits the new table cannot hold")
    # Their indexes, foreign keys and the visitor_role check go with the columns.
    for column in ("student_id", "visitor_role", "visitor_id", "visit_date", "summary", "recommendation",
                   "created_by_staff_id"):
        op.drop_column("coop_visits", column)

    for column in (
        sa.Column("round_no", sa.Integer(), nullable=False),
        sa.Column("visit_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("location", sa.String(500), nullable=False),
        sa.Column("outside_window_reason", sa.Text()),
        _when("acknowledged_at"),
        sa.Column("reschedule_reason", sa.Text()),
        _when("reschedule_requested_at"),
        _when("reschedule_answered_at"),
        sa.Column("cancel_reason", sa.Text()),
        sa.Column("findings", sa.Text()),
        sa.Column("mentor_notes", sa.Text()),
        sa.Column("student_progress", sa.Text()),
        _when("submitted_at"),
        sa.Column("report_author_id", postgresql.UUID(as_uuid=True)),
    ):
        op.add_column("coop_visits", column)
    op.create_foreign_key("coop_visits_report_author_id_fkey", "coop_visits", "advisors",
                          ["report_author_id"], ["advisor_id"], ondelete="SET NULL")
    op.create_check_constraint("ck_coop_visits_round", "coop_visits", "round_no IN (1, 2)")
    op.create_check_constraint(
        "ck_coop_visits_completed", "coop_visits",
        "status <> 'completed' OR (submitted_at IS NOT NULL AND findings IS NOT NULL "
        "AND student_progress IS NOT NULL)",
    )
    op.create_check_constraint("ck_coop_visits_cancelled", "coop_visits",
                               "status <> 'cancelled' OR cancel_reason IS NOT NULL")
    op.create_index("uq_coop_visits_round", "coop_visits", ["internship_id", "round_no"], unique=True,
                    postgresql_where=sa.text("status <> 'cancelled'"))
    op.create_index("ix_coop_visits_report_author_id", "coop_visits", ["report_author_id"])

    op.create_table(
        "coop_visit_files",
        sa.Column("file_id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_random_uuid()"),
                  nullable=False),
        sa.Column("visit_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("file_path", sa.String(500), nullable=False),
        sa.Column("file_name", sa.String(255), nullable=False),
        sa.Column("uploaded_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("file_id", name="coop_visit_files_pkey"),
        sa.ForeignKeyConstraint(["visit_id"], ["coop_visits.visit_id"], name="coop_visit_files_visit_id_fkey",
                                ondelete="CASCADE"),
    )
    op.create_index("ix_coop_visit_files_visit_id", "coop_visit_files", ["visit_id"])
    op.execute("ALTER TABLE coop_visit_files ENABLE ROW LEVEL SECURITY")

    for window in WINDOWS:
        first, last = f"{window}_starts_on", f"{window}_ends_on"
        op.add_column("cwie_settings", sa.Column(first, sa.Date()))
        op.add_column("cwie_settings", sa.Column(last, sa.Date()))
        op.create_check_constraint(
            f"ck_cwie_settings_{window}", "cwie_settings",
            f"({first} IS NULL AND {last} IS NULL) OR "
            f"({first} IS NOT NULL AND {last} IS NOT NULL AND {last} >= {first})",
        )


def downgrade() -> None:
    _refuse("downgraded", "SELECT 1 FROM coop_visits", "there are visits the old table cannot hold")
    _refuse(
        "downgraded",
        "SELECT 1 FROM cwie_settings WHERE visit_round1_starts_on IS NOT NULL OR visit_round2_starts_on IS NOT NULL",
        "visit round windows are set",
    )
    for window in WINDOWS:
        op.drop_constraint(f"ck_cwie_settings_{window}", "cwie_settings", type_="check")
        op.drop_column("cwie_settings", f"{window}_starts_on")
        op.drop_column("cwie_settings", f"{window}_ends_on")

    # Dropping the table drops its index and row level security with it.
    op.drop_table("coop_visit_files")
    # Dropping a column drops its indexes, foreign key and checks.
    for column in NEW_COLUMNS:
        op.drop_column("coop_visits", column)

    op.add_column("coop_visits", sa.Column("student_id", sa.Integer(), nullable=False))
    op.add_column("coop_visits", sa.Column("visitor_role", sa.String(20), nullable=False))
    op.add_column("coop_visits", sa.Column("visitor_id", postgresql.UUID(as_uuid=True), nullable=False))
    op.add_column("coop_visits", sa.Column("visit_date", sa.Date(), nullable=False))
    op.add_column("coop_visits", sa.Column("summary", sa.Text()))
    op.add_column("coop_visits", sa.Column("recommendation", sa.Text()))
    op.add_column("coop_visits", sa.Column("created_by_staff_id", postgresql.UUID(as_uuid=True)))
    op.create_foreign_key("coop_visits_student_id_fkey", "coop_visits", "students", ["student_id"], ["id"])
    op.create_foreign_key("coop_visits_created_by_staff_id_fkey", "coop_visits", "staffs",
                          ["created_by_staff_id"], ["staff_id"], ondelete="SET NULL")
    op.create_check_constraint("ck_coop_visits_visitor_role", "coop_visits",
                               "visitor_role IN ('staff', 'advisor')")
    op.create_index("ix_coop_visits_student_id", "coop_visits", ["student_id"])
    op.create_index("ix_coop_visits_visitor", "coop_visits", ["visitor_role", "visitor_id"])
    op.create_index("ix_coop_visits_visit_date", "coop_visits", ["visit_date"])
