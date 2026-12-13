"""add cwie_settings and the OTP policy columns

Revision ID: e959a5da0771
Revises: c3194d377ae5
Create Date: 2026-12-13 00:00:00.000000

``cwie_settings`` holds one row per academic year. A NULL threshold means
that rule is not set yet. ``min_gpax`` 2.25 is seeded for the current year.

The new ``system_settings`` columns are seeded with what the backend and
the sign-in screen enforce today; reading them is a later change.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "e959a5da0771"
down_revision: Union[str, Sequence[str], None] = "c3194d377ae5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


OTP_COLUMNS = (
    # name, default, lowest, highest
    ("otp_max_attempts", 5, 1, 20),
    ("otp_lock_seconds", 900, 60, 86400),
    ("otp_resend_seconds", 30, 0, 3600),
)


def upgrade() -> None:
    op.create_table(
        "cwie_settings",
        sa.Column(
            "cwie_setting_id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column(
            "academic_year_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column("min_gpax", sa.Numeric(3, 2), nullable=True),
        sa.Column("min_earned_credits", sa.Integer(), nullable=True),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), nullable=True),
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
            "min_gpax BETWEEN 0 AND 4",
            name="ck_cwie_settings_min_gpax",
        ),
        sa.CheckConstraint(
            "min_earned_credits >= 0",
            name="ck_cwie_settings_min_earned_credits",
        ),
        sa.ForeignKeyConstraint(
            ["academic_year_id"],
            ["academic_years.year_id"],
            name="cwie_settings_academic_year_id_fkey",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["updated_by"],
            ["users.user_id"],
            name="cwie_settings_updated_by_fkey",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("cwie_setting_id"),
        sa.UniqueConstraint(
            "academic_year_id",
            name="uq_cwie_settings_academic_year_id",
        ),
    )
    op.create_index(
        "ix_cwie_settings_updated_by",
        "cwie_settings",
        ["updated_by"],
    )
    # The backend connects as a role that bypasses RLS; with no policy the
    # table is closed to Supabase's public API roles.
    op.execute("ALTER TABLE cwie_settings ENABLE ROW LEVEL SECURITY")
    op.execute(
        "INSERT INTO cwie_settings (academic_year_id, min_gpax) "
        "SELECT year_id, 2.25 FROM academic_years WHERE is_current"
    )

    for name, default, lowest, highest in OTP_COLUMNS:
        op.add_column(
            "system_settings",
            sa.Column(
                name,
                sa.Integer(),
                server_default=str(default),
                nullable=False,
            ),
        )
        op.create_check_constraint(
            f"ck_system_settings_{name}",
            "system_settings",
            f"{name} BETWEEN {lowest} AND {highest}",
        )


def downgrade() -> None:
    for name, _default, _lowest, _highest in reversed(OTP_COLUMNS):
        op.drop_constraint(
            f"ck_system_settings_{name}",
            "system_settings",
            type_="check",
        )
        op.drop_column("system_settings", name)

    op.drop_index("ix_cwie_settings_updated_by", table_name="cwie_settings")
    op.drop_table("cwie_settings")
