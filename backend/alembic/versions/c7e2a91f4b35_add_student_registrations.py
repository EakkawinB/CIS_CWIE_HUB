"""student registrations, eligibility status and the registration window

Revision ID: c7e2a91f4b35
Revises: b1dbcf6bb3c4
Create Date: 2026-12-17 00:00:00.000000

R3 (approved by Night, 2026-12-17):

* ``student_registrations``: one row per submission, so history is kept. The
  student is referenced by ``students.id`` (``student_row_id``), because
  ``students.student_id`` is the 13-digit student code, not a key.
* ``students.eligibility_status``: derived from the latest registration and
  written in the same transaction as it. Existing rows become
  'not_registered'.
* ``students.first_name_en`` / ``last_name_en``: the form shows the English
  name in the English UI. NULL until the roster import fills them.
* ``cwie_settings.registration_opens_at`` / ``registration_closes_at``: NULL
  means registration is closed. No dates are seeded.

Expand step: nothing old is changed or removed (``registration_requests``
stays). Downgrade drops everything added here, with the data entered since.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "c7e2a91f4b35"
down_revision: Union[str, Sequence[str], None] = "b1dbcf6bb3c4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("students", sa.Column("first_name_en", sa.String(length=100), nullable=True))
    op.add_column("students", sa.Column("last_name_en", sa.String(length=100), nullable=True))
    op.add_column(
        "students",
        sa.Column(
            "eligibility_status",
            sa.String(length=20),
            server_default="not_registered",
            nullable=False,
        ),
    )
    op.create_check_constraint(
        "ck_students_eligibility_status",
        "students",
        "eligibility_status IN ('not_registered', 'pending', 'approved', 'rejected')",
    )
    op.create_index("ix_students_eligibility_status", "students", ["eligibility_status"])

    op.add_column(
        "cwie_settings",
        sa.Column("registration_opens_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "cwie_settings",
        sa.Column("registration_closes_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_check_constraint(
        "ck_cwie_settings_registration_window",
        "cwie_settings",
        "registration_opens_at < registration_closes_at",
    )

    op.create_table(
        "student_registrations",
        sa.Column(
            "registration_id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("student_row_id", sa.Integer(), nullable=False),
        sa.Column("academic_year_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("gpax", sa.Numeric(3, 2), nullable=False),
        sa.Column("earned_credits", sa.Integer(), nullable=False),
        sa.Column("transcript_path", sa.String(length=500), nullable=False),
        sa.Column("auto_check_passed", sa.Boolean(), nullable=False),
        sa.Column("auto_check_notes", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=20), server_default="submitted", nullable=False),
        sa.Column(
            "submitted_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("reviewed_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("review_note", sa.Text(), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("gpax BETWEEN 0 AND 4", name="ck_student_registrations_gpax"),
        sa.CheckConstraint("earned_credits >= 0", name="ck_student_registrations_earned_credits"),
        sa.CheckConstraint(
            "status IN ('submitted', 'approved', 'rejected')",
            name="ck_student_registrations_status",
        ),
        sa.ForeignKeyConstraint(
            ["student_row_id"],
            ["students.id"],
            name="student_registrations_student_row_id_fkey",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["academic_year_id"],
            ["academic_years.year_id"],
            name="student_registrations_academic_year_id_fkey",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["reviewed_by"],
            ["users.user_id"],
            name="student_registrations_reviewed_by_fkey",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("registration_id", name="student_registrations_pkey"),
    )
    for column in ("student_row_id", "academic_year_id", "reviewed_by", "status"):
        op.create_index(
            f"ix_student_registrations_{column}", "student_registrations", [column]
        )
    # One registration may wait for review per student and academic year.
    op.create_index(
        "uq_student_registrations_waiting",
        "student_registrations",
        ["student_row_id", "academic_year_id"],
        unique=True,
        postgresql_where=sa.text("status = 'submitted'"),
    )
    # The backend connects as a role that bypasses RLS; with no policy the
    # table is closed to Supabase's public API roles.
    op.execute("ALTER TABLE student_registrations ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("student_registrations")
    op.drop_constraint("ck_cwie_settings_registration_window", "cwie_settings", type_="check")
    op.drop_column("cwie_settings", "registration_closes_at")
    op.drop_column("cwie_settings", "registration_opens_at")
    op.drop_index("ix_students_eligibility_status", table_name="students")
    op.drop_constraint("ck_students_eligibility_status", "students", type_="check")
    op.drop_column("students", "eligibility_status")
    op.drop_column("students", "last_name_en")
    op.drop_column("students", "first_name_en")
