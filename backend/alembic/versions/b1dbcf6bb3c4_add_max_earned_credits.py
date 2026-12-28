"""add cwie_settings.max_earned_credits

Revision ID: b1dbcf6bb3c4
Revises: d3f9a2b6c814
Create Date: 2026-12-16 00:00:00.000000

The most credits a student can have before co-op. Entering more is a typing
mistake, not a failed rule (R3). NULL means no cap is set. 110 is the interim
value, seeded for the current year only.

Expand step: the column is nullable and nothing reads it yet. Downgrade drops
it together with whatever staff had entered there.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b1dbcf6bb3c4"
down_revision: Union[str, Sequence[str], None] = "d3f9a2b6c814"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "cwie_settings",
        sa.Column("max_earned_credits", sa.Integer(), nullable=True),
    )
    op.create_check_constraint(
        "ck_cwie_settings_max_earned_credits",
        "cwie_settings",
        "max_earned_credits >= 0",
    )
    op.execute(
        "UPDATE cwie_settings SET max_earned_credits = 110, updated_at = now() "
        "WHERE academic_year_id IN "
        "(SELECT year_id FROM academic_years WHERE is_current)"
    )


def downgrade() -> None:
    op.drop_constraint(
        "ck_cwie_settings_max_earned_credits",
        "cwie_settings",
        type_="check",
    )
    op.drop_column("cwie_settings", "max_earned_credits")
