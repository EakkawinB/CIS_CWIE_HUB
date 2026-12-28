"""add mentor company scope, timesheets, and evaluations

Revision ID: f2c7a9d1e640
Revises: d4c8a1e6f920
Create Date: 2026-12-06 00:00:00.000000

Additive Batch B2 schema:
  * ``mentors.company_id`` links an external mentor to the company they
    supervise (nullable for existing rows; staff assigns it later).
  * ``timesheets`` stores one weekly work log per internship/week, with the
    mentor review state.
  * ``evaluations`` stores one mentor evaluation per internship/period.
  * indexes for the mentor-scoped queries (mentor company, timesheet status,
    evaluation mentor/student).
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "f2c7a9d1e640"
down_revision: Union[str, Sequence[str], None] = "d4c8a1e6f920"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # --- mentors: company link -------------------------------------------
    op.add_column(
        "mentors",
        sa.Column(
            "company_id",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
    )
    op.create_foreign_key(
        "mentors_company_id_fkey",
        "mentors",
        "companies",
        ["company_id"],
        ["company_id"],
        ondelete="SET NULL",
    )
    op.create_index(
        "ix_mentors_company_id",
        "mentors",
        ["company_id"],
        unique=False,
    )

    # Note: live already has ix_positions_company_id; the Position model now
    # declares index=True to match it, so this migration must not create it.

    # --- timesheets -------------------------------------------------------
    op.create_table(
        "timesheets",
        sa.Column(
            "timesheet_id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("student_id", sa.Integer(), nullable=False),
        sa.Column(
            "internship_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column("week_start_date", sa.Date(), nullable=False),
        sa.Column("week_end_date", sa.Date(), nullable=False),
        sa.Column("total_hours", sa.Numeric(5, 2), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column(
            "status",
            sa.String(length=20),
            server_default="pending",
            nullable=False,
        ),
        sa.Column("review_note", sa.Text(), nullable=True),
        sa.Column(
            "reviewed_by",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
        sa.Column(
            "reviewed_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'approved', 'rejected')",
            name="ck_timesheets_status",
        ),
        sa.CheckConstraint(
            "week_end_date >= week_start_date",
            name="ck_timesheets_week_range",
        ),
        sa.CheckConstraint(
            "total_hours > 0 AND total_hours <= 168",
            name="ck_timesheets_total_hours",
        ),
        sa.ForeignKeyConstraint(
            ["student_id"],
            ["students.id"],
            name="timesheets_student_id_fkey",
        ),
        sa.ForeignKeyConstraint(
            ["internship_id"],
            ["internships.internship_id"],
            name="timesheets_internship_id_fkey",
        ),
        sa.ForeignKeyConstraint(
            ["reviewed_by"],
            ["mentors.mentor_id"],
            name="timesheets_reviewed_by_fkey",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint(
            "timesheet_id",
            name="timesheets_pkey",
        ),
        sa.UniqueConstraint(
            "internship_id",
            "week_start_date",
            name="uq_timesheets_internship_week",
        ),
    )
    op.create_index(
        "ix_timesheets_student_id",
        "timesheets",
        ["student_id"],
        unique=False,
    )
    op.create_index(
        "ix_timesheets_status",
        "timesheets",
        ["status"],
        unique=False,
    )
    op.create_index(
        "ix_timesheets_reviewed_by",
        "timesheets",
        ["reviewed_by"],
        unique=False,
    )

    # --- evaluations ------------------------------------------------------
    op.create_table(
        "evaluations",
        sa.Column(
            "evaluation_id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("student_id", sa.Integer(), nullable=False),
        sa.Column(
            "internship_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column(
            "mentor_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column("period", sa.String(length=20), nullable=False),
        sa.Column(
            "criteria_scores",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
        ),
        sa.Column("total_score", sa.Numeric(5, 2), nullable=False),
        sa.Column("comments", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "total_score >= 0 AND total_score <= 100",
            name="ck_evaluations_total_score",
        ),
        sa.ForeignKeyConstraint(
            ["student_id"],
            ["students.id"],
            name="evaluations_student_id_fkey",
        ),
        sa.ForeignKeyConstraint(
            ["internship_id"],
            ["internships.internship_id"],
            name="evaluations_internship_id_fkey",
        ),
        sa.ForeignKeyConstraint(
            ["mentor_id"],
            ["mentors.mentor_id"],
            name="evaluations_mentor_id_fkey",
        ),
        sa.PrimaryKeyConstraint(
            "evaluation_id",
            name="evaluations_pkey",
        ),
        sa.UniqueConstraint(
            "internship_id",
            "period",
            name="uq_evaluations_internship_period",
        ),
    )
    op.create_index(
        "ix_evaluations_mentor_id",
        "evaluations",
        ["mentor_id"],
        unique=False,
    )
    op.create_index(
        "ix_evaluations_student_id",
        "evaluations",
        ["student_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_table("evaluations")
    op.drop_table("timesheets")
    op.drop_index("ix_mentors_company_id", table_name="mentors")
    op.drop_constraint(
        "mentors_company_id_fkey",
        "mentors",
        type_="foreignkey",
    )
    op.drop_column("mentors", "company_id")
