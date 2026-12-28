"""application statuses of R7, closed reason, several open applications

Revision ID: b8e5a1d3c967
Revises: a6d4f1c8b250
Create Date: 2026-12-25 00:00:00.000000

Module 4, step 4b (R7; file approved by Night, 2026-12-25). NOT applied: running
it needs its own approval, together with the code that uses the new statuses.

* ``status``: applied / interview_scheduled / waiting_result become
  pending_review, accepted becomes confirmed, rejected becomes
  interview_rejected.
* ``closed_reason`` says the system closed an application (position_full).
* A student may hold several open applications, but one per position.
* ``start_date`` / ``end_date``: one student's dates, copied from the position
  when the place is offered.
* ``cwie_settings.max_concurrent_applications``: NULL means no limit.
* The interview columns R7 does not use are dropped. The upgrade stops if any of
  them holds a value.

The downgrade stops when an application holds something the old schema cannot
(a new status or a closed reason). It also fails, changing nothing, while a
student has more than one open application. No row is ever deleted. The old
waiting_result cannot be told apart after the upgrade: it comes back as applied,
or interview_scheduled when an interview time is set.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b8e5a1d3c967"
down_revision: Union[str, Sequence[str], None] = "a6d4f1c8b250"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


TABLE = "student_applications"
STATUS_CHECK = "ck_student_applications_status"
CLOSED_REASON_CHECK = "ck_student_applications_closed_reason"
DATES_CHECK = "ck_student_applications_date_range"
SETTINGS = "cwie_settings"
LIMIT_CHECK = "ck_cwie_settings_max_concurrent_applications"
OLD_INDEX = "uq_student_applications_one_active_per_student"
NEW_INDEX = "uq_student_applications_one_open_per_position"

OLD_STATUSES = "'applied', 'interview_scheduled', 'waiting_result', 'accepted', 'rejected'"
NEW_STATUSES = (
    "'pending_review', 'interview_passed', 'interview_rejected', 'placement_offered', "
    "'placement_rejected', 'confirmed', 'declined', 'withdrawn'"
)


def _stop_if(condition: str, message: str) -> None:
    # A DO block also guards the SQL preview (``--sql``), where nothing is read.
    op.execute(
        f"DO $$ BEGIN IF EXISTS (SELECT 1 FROM {TABLE} WHERE {condition}) "
        f"THEN RAISE EXCEPTION '{message}'; END IF; END $$"
    )


def upgrade() -> None:
    _stop_if(
        "interview_channel IS NOT NULL OR interview_details IS NOT NULL "
        "OR interview_completed_at IS NOT NULL OR interview_attended IS NOT NULL",
        "old interview columns hold data",
    )

    op.drop_index(OLD_INDEX, table_name=TABLE)
    op.drop_constraint(STATUS_CHECK, TABLE, type_="check")
    op.execute(
        f"UPDATE {TABLE} SET status = CASE status "
        "WHEN 'accepted' THEN 'confirmed' "
        "WHEN 'rejected' THEN 'interview_rejected' "
        "ELSE 'pending_review' END"
    )
    op.alter_column(TABLE, "status", server_default="pending_review")
    op.create_check_constraint(STATUS_CHECK, TABLE, f"status IN ({NEW_STATUSES})")

    op.add_column(TABLE, sa.Column("closed_reason", sa.String(length=30), nullable=True))
    op.create_check_constraint(CLOSED_REASON_CHECK, TABLE, "closed_reason IN ('position_full')")

    op.add_column(TABLE, sa.Column("start_date", sa.Date(), nullable=True))
    op.add_column(TABLE, sa.Column("end_date", sa.Date(), nullable=True))
    op.create_check_constraint(DATES_CHECK, TABLE, "end_date >= start_date")
    op.add_column(SETTINGS, sa.Column("max_concurrent_applications", sa.Integer(), nullable=True))
    op.create_check_constraint(LIMIT_CHECK, SETTINGS, "max_concurrent_applications >= 1")

    op.create_index(
        NEW_INDEX,
        TABLE,
        ["student_id", "position_id"],
        unique=True,
        postgresql_where=sa.text(
            "status IN ('pending_review', 'interview_passed', 'placement_offered')"
        ),
    )

    for column in ("interview_channel", "interview_details",
                   "interview_completed_at", "interview_attended"):
        op.drop_column(TABLE, column)


def downgrade() -> None:
    _stop_if(
        "status NOT IN ('pending_review', 'confirmed', 'interview_rejected') "
        "OR closed_reason IS NOT NULL",
        "applications use statuses the old schema cannot hold",
    )

    op.add_column(TABLE, sa.Column("interview_channel", sa.String(length=20), nullable=True))
    op.add_column(TABLE, sa.Column("interview_details", sa.Text(), nullable=True))
    op.add_column(TABLE, sa.Column("interview_attended", sa.Boolean(), nullable=True))
    op.add_column(TABLE, sa.Column("interview_completed_at", sa.DateTime(timezone=True), nullable=True))

    op.drop_index(NEW_INDEX, table_name=TABLE)
    op.drop_constraint(LIMIT_CHECK, SETTINGS, type_="check")
    op.drop_column(SETTINGS, "max_concurrent_applications")
    op.drop_constraint(DATES_CHECK, TABLE, type_="check")
    op.drop_column(TABLE, "end_date")
    op.drop_column(TABLE, "start_date")
    op.drop_constraint(CLOSED_REASON_CHECK, TABLE, type_="check")
    op.drop_column(TABLE, "closed_reason")

    op.drop_constraint(STATUS_CHECK, TABLE, type_="check")
    op.execute(
        f"UPDATE {TABLE} SET status = CASE "
        "WHEN status = 'confirmed' THEN 'accepted' "
        "WHEN status = 'interview_rejected' THEN 'rejected' "
        "WHEN interview_at IS NOT NULL THEN 'interview_scheduled' "
        "ELSE 'applied' END"
    )
    op.alter_column(TABLE, "status", server_default="applied")
    op.create_check_constraint(STATUS_CHECK, TABLE, f"status IN ({OLD_STATUSES})")
    op.create_index(
        OLD_INDEX,
        TABLE,
        ["student_id"],
        unique=True,
        postgresql_where=sa.text("status IN ('applied', 'interview_scheduled', 'waiting_result')"),
    )
