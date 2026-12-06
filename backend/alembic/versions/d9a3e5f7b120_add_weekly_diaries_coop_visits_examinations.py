"""add weekly diaries, coop visits, and examinations

Revision ID: d9a3e5f7b120
Revises: b7e5f1c9d230
Create Date: 2026-12-06 00:00:00.000000

Batch B4 additive schema:
  * ``weekly_diaries``: one weekly student report per internship/week with
    advisor review state.
  * ``coop_visits``: supervision visits by staff or advisors.
  * ``examinations``: one examination schedule/result per internship.

``coop_visits.visitor_id`` is polymorphic (staffs or advisors), so it has no
single FK; the service validates it against ``visitor_role``.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "d9a3e5f7b120"
down_revision: Union[str, Sequence[str], None] = "b7e5f1c9d230"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # --- weekly_diaries ---------------------------------------------------
    op.create_table(
        "weekly_diaries",
        sa.Column(
            "diary_id",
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
        sa.Column("work_content", sa.Text(), nullable=False),
        sa.Column("problems", sa.Text(), nullable=True),
        sa.Column("total_hours", sa.Numeric(5, 2), nullable=False),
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
            name="ck_weekly_diaries_status",
        ),
        sa.CheckConstraint(
            "week_end_date >= week_start_date",
            name="ck_weekly_diaries_week_range",
        ),
        sa.CheckConstraint(
            "total_hours > 0 AND total_hours <= 168",
            name="ck_weekly_diaries_total_hours",
        ),
        sa.CheckConstraint(
            "length(trim(work_content)) > 0",
            name="ck_weekly_diaries_work_content",
        ),
        sa.ForeignKeyConstraint(
            ["student_id"],
            ["students.id"],
            name="weekly_diaries_student_id_fkey",
        ),
        sa.ForeignKeyConstraint(
            ["internship_id"],
            ["internships.internship_id"],
            name="weekly_diaries_internship_id_fkey",
        ),
        sa.ForeignKeyConstraint(
            ["reviewed_by"],
            ["advisors.advisor_id"],
            name="weekly_diaries_reviewed_by_fkey",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint(
            "diary_id",
            name="weekly_diaries_pkey",
        ),
        sa.UniqueConstraint(
            "internship_id",
            "week_start_date",
            name="uq_weekly_diaries_internship_week",
        ),
    )
    op.create_index(
        "ix_weekly_diaries_student_id",
        "weekly_diaries",
        ["student_id"],
        unique=False,
    )
    op.create_index(
        "ix_weekly_diaries_status",
        "weekly_diaries",
        ["status"],
        unique=False,
    )
    op.create_index(
        "ix_weekly_diaries_reviewed_by",
        "weekly_diaries",
        ["reviewed_by"],
        unique=False,
    )

    # --- coop_visits ------------------------------------------------------
    op.create_table(
        "coop_visits",
        sa.Column(
            "visit_id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column(
            "internship_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column("student_id", sa.Integer(), nullable=False),
        sa.Column("visitor_role", sa.String(length=20), nullable=False),
        sa.Column(
            "visitor_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column("visit_date", sa.Date(), nullable=False),
        sa.Column("summary", sa.Text(), nullable=True),
        sa.Column("recommendation", sa.Text(), nullable=True),
        sa.Column(
            "status",
            sa.String(length=20),
            server_default="scheduled",
            nullable=False,
        ),
        sa.Column(
            "created_by_staff_id",
            postgresql.UUID(as_uuid=True),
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
            "visitor_role IN ('staff', 'advisor')",
            name="ck_coop_visits_visitor_role",
        ),
        sa.CheckConstraint(
            "status IN ('scheduled', 'completed', 'cancelled')",
            name="ck_coop_visits_status",
        ),
        sa.ForeignKeyConstraint(
            ["internship_id"],
            ["internships.internship_id"],
            name="coop_visits_internship_id_fkey",
        ),
        sa.ForeignKeyConstraint(
            ["student_id"],
            ["students.id"],
            name="coop_visits_student_id_fkey",
        ),
        sa.ForeignKeyConstraint(
            ["created_by_staff_id"],
            ["staffs.staff_id"],
            name="coop_visits_created_by_staff_id_fkey",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint(
            "visit_id",
            name="coop_visits_pkey",
        ),
    )
    op.create_index(
        "ix_coop_visits_internship_id",
        "coop_visits",
        ["internship_id"],
        unique=False,
    )
    op.create_index(
        "ix_coop_visits_student_id",
        "coop_visits",
        ["student_id"],
        unique=False,
    )
    op.create_index(
        "ix_coop_visits_visitor",
        "coop_visits",
        ["visitor_role", "visitor_id"],
        unique=False,
    )
    op.create_index(
        "ix_coop_visits_visit_date",
        "coop_visits",
        ["visit_date"],
        unique=False,
    )
    op.create_index(
        "ix_coop_visits_status",
        "coop_visits",
        ["status"],
        unique=False,
    )

    # --- examinations -----------------------------------------------------
    op.create_table(
        "examinations",
        sa.Column(
            "examination_id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column(
            "internship_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column("student_id", sa.Integer(), nullable=False),
        sa.Column(
            "exam_date",
            sa.DateTime(timezone=True),
            nullable=False,
        ),
        sa.Column("location", sa.String(length=255), nullable=True),
        sa.Column("examiners", sa.Text(), nullable=True),
        sa.Column("result", sa.Text(), nullable=True),
        sa.Column("grade", sa.String(length=10), nullable=True),
        sa.Column(
            "status",
            sa.String(length=20),
            server_default="scheduled",
            nullable=False,
        ),
        sa.Column(
            "created_by_staff_id",
            postgresql.UUID(as_uuid=True),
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
            "status IN ('scheduled', 'completed', 'cancelled')",
            name="ck_examinations_status",
        ),
        sa.ForeignKeyConstraint(
            ["internship_id"],
            ["internships.internship_id"],
            name="examinations_internship_id_fkey",
        ),
        sa.ForeignKeyConstraint(
            ["student_id"],
            ["students.id"],
            name="examinations_student_id_fkey",
        ),
        sa.ForeignKeyConstraint(
            ["created_by_staff_id"],
            ["staffs.staff_id"],
            name="examinations_created_by_staff_id_fkey",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint(
            "examination_id",
            name="examinations_pkey",
        ),
        sa.UniqueConstraint(
            "internship_id",
            name="uq_examinations_internship",
        ),
    )
    op.create_index(
        "ix_examinations_student_id",
        "examinations",
        ["student_id"],
        unique=False,
    )
    op.create_index(
        "ix_examinations_exam_date",
        "examinations",
        ["exam_date"],
        unique=False,
    )
    op.create_index(
        "ix_examinations_status",
        "examinations",
        ["status"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_table("examinations")
    op.drop_table("coop_visits")
    op.drop_table("weekly_diaries")
