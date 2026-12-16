"""add users.phone

Revision ID: a4c8e1d7f205
Revises: b7d2f4a1c953
Create Date: 2026-12-16 00:00:00.000000

R22 point 12: one optional phone number per account, shown on the profile and
used by the assigned advisor, the student's mentor and the department staff
to arrange visits. Who may see it is enforced in the service layer, not here.

Schema change only: one nullable column, no default, no backfill (the data is
test data, R13). The ``phone`` columns on ``students``, ``advisors``,
``mentors`` and ``staff`` are left alone for a later clean-up.

Reversible: ``downgrade`` drops the column (any phone numbers entered after
the upgrade are lost, which is the expected cost of going back).
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a4c8e1d7f205"
down_revision: Union[str, Sequence[str], None] = "b7d2f4a1c953"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("phone", sa.String(length=50), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "phone")
