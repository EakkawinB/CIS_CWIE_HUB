"""add company and position columns used by the landing page

Revision ID: c3194d377ae5
Revises: e5b1c8a4f930
Create Date: 2026-12-13 00:00:00.000000

Additive only. ``companies.is_active`` keeps its meaning (soft delete);
``companies.status`` is the business state. A position with
``proposed_by_student_id`` is visible to that student only.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c3194d377ae5"
down_revision: Union[str, Sequence[str], None] = "e5b1c8a4f930"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "companies",
        sa.Column(
            "show_on_landing",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )
    op.add_column(
        "companies",
        sa.Column(
            "status",
            sa.String(length=20),
            server_default="active",
            nullable=False,
        ),
    )
    op.add_column(
        "companies",
        sa.Column("status_reason", sa.Text(), nullable=True),
    )
    op.create_check_constraint(
        "ck_companies_status",
        "companies",
        "status IN ('active', 'paused', 'blocked')",
    )
    op.create_index("ix_companies_status", "companies", ["status"])
    op.create_index(
        "ix_companies_show_on_landing",
        "companies",
        ["show_on_landing"],
        postgresql_where=sa.text("show_on_landing"),
    )

    op.add_column(
        "positions",
        sa.Column("application_deadline", sa.Date(), nullable=True),
    )
    op.add_column(
        "positions",
        sa.Column("proposed_by_student_id", sa.Integer(), nullable=True),
    )
    op.create_foreign_key(
        "positions_proposed_by_student_id_fkey",
        "positions",
        "students",
        ["proposed_by_student_id"],
        ["id"],
        ondelete="RESTRICT",
    )
    op.create_index(
        "ix_positions_proposed_by_student_id",
        "positions",
        ["proposed_by_student_id"],
    )
    op.create_index("ix_positions_status", "positions", ["status"])


def downgrade() -> None:
    op.drop_index("ix_positions_status", table_name="positions")
    op.drop_index(
        "ix_positions_proposed_by_student_id", table_name="positions"
    )
    op.drop_constraint(
        "positions_proposed_by_student_id_fkey",
        "positions",
        type_="foreignkey",
    )
    op.drop_column("positions", "proposed_by_student_id")
    op.drop_column("positions", "application_deadline")

    op.drop_index("ix_companies_show_on_landing", table_name="companies")
    op.drop_index("ix_companies_status", table_name="companies")
    op.drop_constraint("ck_companies_status", "companies", type_="check")
    op.drop_column("companies", "status_reason")
    op.drop_column("companies", "status")
    op.drop_column("companies", "show_on_landing")
