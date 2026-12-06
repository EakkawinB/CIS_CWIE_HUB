"""baseline for the live database revision that had no file

Revision ID: 7a1f3c9d2e40
Revises: 001_add_missing_tables, 002_add_advisor_position_internship,
         4d2f8a6c1b90
Create Date: 2026-12-05 00:00:00.000000

The live Supabase database is stamped with ``7a1f3c9d2e40`` but that revision
never existed in this repository (schema drift). This placeholder makes the
revision graph resolvable for the live database and merges the three heads
that existed before it.

It performs no DDL: the live schema already contains all of those changes.
Merging the old heads here means ``alembic upgrade head`` does not replay
them on top of the live database (their operations assume an older schema
and would fail). Databases that are still on one of the old heads will run
the missing branch revisions first, then this no-op merge.
"""
from typing import Sequence, Union

# revision identifiers, used by Alembic.
revision: str = "7a1f3c9d2e40"
down_revision: Union[str, Sequence[str], None] = (
    "001_add_missing_tables",
    "002_add_advisor_position_internship",
    "4d2f8a6c1b90",
)
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """No-op: the live database already has this schema."""


def downgrade() -> None:
    """No-op: this revision only records the live baseline."""
