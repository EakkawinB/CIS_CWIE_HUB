"""company proposals a student sends to department staff

Revision ID: c4a7e9b1d253
Revises: b8e5a1d3c967
Create Date: 2026-12-25 00:00:00.000000

Module 4, step 4c (R12, R32). Written with Night's approval (2026-12-25); NOT
applied anywhere but a throwaway database until Night approves the run.

One new table and nothing else: ``positions.proposed_by_student_id`` has existed
since c3194d377ae5, so code that does not use proposals runs with or without it.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "c4a7e9b1d253"
down_revision: Union[str, Sequence[str], None] = "b8e5a1d3c967"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


TABLE = "company_proposals"
INDEXED = ("student_id", "academic_year_id", "job_field_id", "status", "reviewed_by", "company_id", "position_id")


def _uuid() -> postgresql.UUID:
    return postgresql.UUID(as_uuid=True)


def _fk(column: str, target: str, ondelete: str = "RESTRICT") -> sa.ForeignKeyConstraint:
    return sa.ForeignKeyConstraint([column], [target], name=f"{TABLE}_{column}_fkey", ondelete=ondelete)


def upgrade() -> None:
    op.create_table(
        TABLE,
        sa.Column("proposal_id", _uuid(), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("student_id", sa.Integer(), nullable=False),
        sa.Column("academic_year_id", _uuid(), nullable=False),
        sa.Column("company_name", sa.String(length=200), nullable=False),
        sa.Column("address", sa.Text(), nullable=False),
        sa.Column("province", sa.String(length=100), nullable=False),
        sa.Column("website", sa.String(length=300)),
        sa.Column("position_name", sa.String(length=100), nullable=False),
        sa.Column("job_field_id", _uuid()),
        sa.Column("job_description", sa.Text(), nullable=False),
        sa.Column("contact_name", sa.String(length=200), nullable=False),
        sa.Column("contact_email", sa.String(length=255), nullable=False),
        sa.Column("contact_phone", sa.String(length=50), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=False),
        sa.Column("attachment_path", sa.String(length=500)),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="pending"),
        sa.Column("review_note", sa.Text()),
        sa.Column("reviewed_by", _uuid()),
        sa.Column("reviewed_at", sa.DateTime(timezone=True)),
        sa.Column("company_id", _uuid()),
        sa.Column("position_id", _uuid()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("status IN ('pending', 'approved', 'rejected', 'cancelled')", name="ck_company_proposals_status"),
        sa.CheckConstraint("end_date >= start_date", name="ck_company_proposals_date_range"),
        sa.CheckConstraint("status <> 'rejected' OR review_note IS NOT NULL",
                           name="ck_company_proposals_reject_note"),
        sa.CheckConstraint("status <> 'approved' OR position_id IS NOT NULL",
                           name="ck_company_proposals_approved_position"),
        _fk("student_id", "students.id"),
        _fk("academic_year_id", "academic_years.year_id"),
        _fk("job_field_id", "job_fields.job_field_id"),
        _fk("reviewed_by", "users.user_id", "SET NULL"),
        _fk("company_id", "companies.company_id"),
        _fk("position_id", "positions.position_id"),
    )
    for column in INDEXED:
        op.create_index(f"ix_{TABLE}_{column}", TABLE, [column])
    op.create_index(
        "uq_company_proposals_one_pending_per_student", TABLE, ["student_id"],
        unique=True, postgresql_where=sa.text("status = 'pending'"),
    )
    # Reached only through the backend, like every other table.
    op.execute(f"ALTER TABLE {TABLE} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table(TABLE)
