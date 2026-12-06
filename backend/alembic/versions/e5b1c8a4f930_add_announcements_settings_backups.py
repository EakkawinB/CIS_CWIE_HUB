"""add announcements, system settings, and backup snapshots

Revision ID: e5b1c8a4f930
Revises: d9a3e5f7b120
Create Date: 2026-12-06 00:00:00.000000

Batch B5 additive schema:
  * ``announcements``: bilingual admin broadcasts with priority/target/active.
  * ``system_settings``: singleton typed row; values are stored and audited
    only and are not wired into the auth/OTP runtime.
  * ``backup_snapshots``: metadata for logical backups produced by
    ``scripts/db_backup.py``; files stay under ``backend/backups/``.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "e5b1c8a4f930"
down_revision: Union[str, Sequence[str], None] = "d9a3e5f7b120"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # --- announcements ----------------------------------------------------
    op.create_table(
        "announcements",
        sa.Column(
            "announcement_id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("title_th", sa.String(length=200), nullable=False),
        sa.Column("title_en", sa.String(length=200), nullable=False),
        sa.Column("body_th", sa.Text(), nullable=False),
        sa.Column("body_en", sa.Text(), nullable=False),
        sa.Column(
            "priority",
            sa.String(length=20),
            server_default="normal",
            nullable=False,
        ),
        sa.Column(
            "target",
            sa.String(length=20),
            server_default="all",
            nullable=False,
        ),
        sa.Column(
            "is_active",
            sa.Boolean(),
            server_default=sa.text("true"),
            nullable=False,
        ),
        sa.Column(
            "created_by",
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
            "priority IN ('normal', 'important', 'critical')",
            name="ck_announcements_priority",
        ),
        sa.CheckConstraint(
            "target IN ('all', 'student', 'advisor', 'mentor', 'staff')",
            name="ck_announcements_target",
        ),
        sa.CheckConstraint(
            "length(trim(title_th)) > 0",
            name="ck_announcements_title_th",
        ),
        sa.CheckConstraint(
            "length(trim(title_en)) > 0",
            name="ck_announcements_title_en",
        ),
        sa.CheckConstraint(
            "length(trim(body_th)) > 0",
            name="ck_announcements_body_th",
        ),
        sa.CheckConstraint(
            "length(trim(body_en)) > 0",
            name="ck_announcements_body_en",
        ),
        sa.ForeignKeyConstraint(
            ["created_by"],
            ["users.user_id"],
            name="announcements_created_by_fkey",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("announcement_id"),
    )
    op.create_index(
        "ix_announcements_feed",
        "announcements",
        ["is_active", "target", "priority", "created_at"],
    )
    op.create_index(
        "ix_announcements_created_at",
        "announcements",
        ["created_at"],
    )
    op.create_index(
        "ix_announcements_created_by",
        "announcements",
        ["created_by"],
    )

    # --- system_settings (singleton) -------------------------------------
    op.create_table(
        "system_settings",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column(
            "maintenance_mode",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
        sa.Column(
            "otp_ttl_seconds",
            sa.Integer(),
            server_default="180",
            nullable=False,
        ),
        sa.Column(
            "max_upload_size_mb",
            sa.Integer(),
            server_default="10",
            nullable=False,
        ),
        sa.Column(
            "updated_by",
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
            "id = 1",
            name="ck_system_settings_singleton",
        ),
        sa.CheckConstraint(
            "otp_ttl_seconds BETWEEN 30 AND 3600",
            name="ck_system_settings_otp_ttl",
        ),
        sa.CheckConstraint(
            "max_upload_size_mb BETWEEN 1 AND 1024",
            name="ck_system_settings_upload_size",
        ),
        sa.ForeignKeyConstraint(
            ["updated_by"],
            ["users.user_id"],
            name="system_settings_updated_by_fkey",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.execute(
        "INSERT INTO system_settings (id) VALUES (1)"
    )

    # --- backup_snapshots -------------------------------------------------
    op.create_table(
        "backup_snapshots",
        sa.Column(
            "backup_id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("prefix", sa.String(length=120), nullable=False),
        sa.Column(
            "status",
            sa.String(length=20),
            server_default="pending",
            nullable=False,
        ),
        sa.Column(
            "schema_filename",
            sa.String(length=255),
            nullable=True,
        ),
        sa.Column(
            "data_filename",
            sa.String(length=255),
            nullable=True,
        ),
        sa.Column(
            "manifest_filename",
            sa.String(length=255),
            nullable=True,
        ),
        sa.Column("size_bytes", sa.BigInteger(), nullable=True),
        sa.Column("error_message", sa.String(length=500), nullable=True),
        sa.Column(
            "created_by",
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
            "started_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),
        sa.Column(
            "completed_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'running', 'completed', 'failed')",
            name="ck_backup_snapshots_status",
        ),
        sa.ForeignKeyConstraint(
            ["created_by"],
            ["users.user_id"],
            name="backup_snapshots_created_by_fkey",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("backup_id"),
        sa.UniqueConstraint(
            "prefix",
            name="uq_backup_snapshots_prefix",
        ),
    )
    op.create_index(
        "ix_backup_snapshots_status",
        "backup_snapshots",
        ["status"],
    )
    op.create_index(
        "ix_backup_snapshots_created_at",
        "backup_snapshots",
        ["created_at"],
    )
    op.create_index(
        "ix_backup_snapshots_created_by",
        "backup_snapshots",
        ["created_by"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_backup_snapshots_created_by",
        table_name="backup_snapshots",
    )
    op.drop_index(
        "ix_backup_snapshots_created_at",
        table_name="backup_snapshots",
    )
    op.drop_index(
        "ix_backup_snapshots_status",
        table_name="backup_snapshots",
    )
    op.drop_table("backup_snapshots")

    op.drop_table("system_settings")

    op.drop_index(
        "ix_announcements_created_by",
        table_name="announcements",
    )
    op.drop_index(
        "ix_announcements_created_at",
        table_name="announcements",
    )
    op.drop_index(
        "ix_announcements_feed",
        table_name="announcements",
    )
    op.drop_table("announcements")
