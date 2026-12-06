"""add audit logs

Revision ID: b7e5f1c9d230
Revises: f2c7a9d1e640
Create Date: 2026-12-06 00:00:00.000000

Append-only audit trail for important actions. The ``details`` JSONB is
sanitized by ``app.services.audit_service`` before insert and must never
contain credentials, OTP values, or tokens.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "b7e5f1c9d230"
down_revision: Union[str, Sequence[str], None] = "f2c7a9d1e640"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "audit_logs",
        sa.Column(
            "audit_id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column(
            "actor_user_id",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
        sa.Column("actor_role", sa.String(length=20), nullable=True),
        sa.Column(
            "action_code",
            sa.String(length=80),
            nullable=False,
        ),
        sa.Column("target_type", sa.String(length=50), nullable=True),
        sa.Column("target_id", sa.String(length=100), nullable=True),
        sa.Column("ip", sa.String(length=45), nullable=True),
        sa.Column(
            "status",
            sa.String(length=20),
            server_default="success",
            nullable=False,
        ),
        sa.Column(
            "details",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "status IN ('success', 'failure')",
            name="ck_audit_logs_status",
        ),
        sa.ForeignKeyConstraint(
            ["actor_user_id"],
            ["users.user_id"],
            name="audit_logs_actor_user_id_fkey",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint(
            "audit_id",
            name="audit_logs_pkey",
        ),
    )
    op.create_index(
        "ix_audit_logs_created_at",
        "audit_logs",
        ["created_at"],
        unique=False,
    )
    op.create_index(
        "ix_audit_logs_actor_user_id",
        "audit_logs",
        ["actor_user_id"],
        unique=False,
    )
    op.create_index(
        "ix_audit_logs_action_code",
        "audit_logs",
        ["action_code"],
        unique=False,
    )
    op.create_index(
        "ix_audit_logs_target",
        "audit_logs",
        ["target_type", "target_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_table("audit_logs")
