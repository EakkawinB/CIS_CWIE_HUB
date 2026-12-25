"""job fields, and the job field and required skills of a position

Revision ID: a6d4f1c8b250
Revises: f3a9c6d2b815
Create Date: 2026-12-25 00:00:00.000000

Module 4, step 4a (R7; file approved by Night, 2026-12-25). NOT yet applied to
CIS_CWIE Hub: running it needs its own approval.

* ``job_fields``: the list Department staff manage. Starts empty.
* ``positions`` gains ``job_field_id`` and ``required_skills``, both nullable so
  existing positions stay valid.
* A position takes at least one student, or has no number yet.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "a6d4f1c8b250"
down_revision: Union[str, Sequence[str], None] = "f3a9c6d2b815"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "job_fields",
        sa.Column("job_field_id", postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("uq_job_fields_name", "job_fields", [sa.text("lower(name)")], unique=True)
    # Reached only through the backend, like every other table.
    op.execute("ALTER TABLE job_fields ENABLE ROW LEVEL SECURITY")

    op.add_column("positions", sa.Column("job_field_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.add_column("positions", sa.Column("required_skills", sa.Text(), nullable=True))
    op.create_foreign_key(
        "positions_job_field_id_fkey", "positions", "job_fields",
        ["job_field_id"], ["job_field_id"], ondelete="RESTRICT",
    )
    op.create_index("ix_positions_job_field_id", "positions", ["job_field_id"])
    op.create_check_constraint("ck_positions_capacity", "positions", "capacity IS NULL OR capacity >= 1")


def downgrade() -> None:
    op.drop_constraint("ck_positions_capacity", "positions", type_="check")
    op.drop_index("ix_positions_job_field_id", table_name="positions")
    op.drop_constraint("positions_job_field_id_fkey", "positions", type_="foreignkey")
    op.drop_column("positions", "required_skills")
    op.drop_column("positions", "job_field_id")
    op.drop_table("job_fields")
