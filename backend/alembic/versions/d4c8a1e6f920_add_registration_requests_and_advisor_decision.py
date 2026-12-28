"""add registration requests and adviser decision attribution

Revision ID: d4c8a1e6f920
Revises: b7e4d2c9a1f0
Create Date: 2026-12-05 00:00:00.000000

This migration is prepared only; it is NOT applied by the application and must
be run by the project owner after merge (``alembic upgrade head``).

Changes:
  * ``student_applications``: record which role decided the outcome and, for
    an adviser, the adviser profile id. ``outcome_recorded_by`` keeps pointing
    at ``staffs.staff_id`` so existing staff attribution is unchanged.
  * ``registration_requests``: queue for self-registration applications that
    staff must review before a ``users`` / ``students`` account is linked.
    Partial unique indexes prevent a second active request per student code
    and a second pending request per email.
  * ``otp_codes``: index on ``created_at`` for the 30-day retention DELETE.

The revision is deliberately linear after the owner's academic-year scope
(``b7e4d2c9a1f0``) so the live database, stamped at that revision, upgrades
directly and downgrades back to it cleanly.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = "d4c8a1e6f920"
down_revision: Union[str, Sequence[str], None] = "b7e4d2c9a1f0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # --- student_applications: adviser attribution ------------------------
    op.add_column(
        "student_applications",
        sa.Column(
            "outcome_recorded_by_role",
            sa.String(length=20),
            nullable=True,
        ),
    )
    op.add_column(
        "student_applications",
        sa.Column(
            "outcome_recorded_by_advisor_id",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
    )
    op.create_foreign_key(
        "student_applications_outcome_recorded_by_advisor_id_fkey",
        "student_applications",
        "advisors",
        ["outcome_recorded_by_advisor_id"],
        ["advisor_id"],
    )
    op.create_check_constraint(
        "ck_student_applications_outcome_role",
        "student_applications",
        "outcome_recorded_by_role IN ('advisor', 'staff')",
    )
    # Existing outcome_recorded_by values are staff ids, so their role is
    # known; adviser decisions did not exist before this migration.
    op.execute(
        "UPDATE student_applications SET outcome_recorded_by_role = 'staff' "
        "WHERE outcome_recorded_by IS NOT NULL "
        "AND outcome_recorded_by_role IS NULL"
    )

    # --- registration_requests -------------------------------------------
    op.create_table(
        "registration_requests",
        sa.Column(
            "request_id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("student_code", sa.String(length=20), nullable=False),
        sa.Column("student_row_id", sa.Integer(), nullable=True),
        sa.Column("full_name", sa.String(length=200), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("declared_gpax", sa.Float(), nullable=True),
        sa.Column("transcript_path", sa.String(), nullable=True),
        sa.Column("transcript_url", sa.String(), nullable=True),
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
            "user_id",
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
            "status IN ('pending', 'approved', 'rejected')",
            name="ck_registration_requests_status",
        ),
        sa.ForeignKeyConstraint(
            ["student_row_id"],
            ["students.id"],
            name="registration_requests_student_row_id_fkey",
        ),
        sa.ForeignKeyConstraint(
            ["reviewed_by"],
            ["staffs.staff_id"],
            name="registration_requests_reviewed_by_fkey",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.user_id"],
            name="registration_requests_user_id_fkey",
        ),
        sa.PrimaryKeyConstraint(
            "request_id",
            name="registration_requests_pkey",
        ),
    )
    op.create_index(
        "ix_registration_requests_status",
        "registration_requests",
        ["status"],
        unique=False,
    )
    op.create_index(
        "ix_registration_requests_student_code",
        "registration_requests",
        ["student_code"],
        unique=False,
    )
    op.create_index(
        "ix_registration_requests_email",
        "registration_requests",
        ["email"],
        unique=False,
    )
    # Database-level guards against duplicate active requests, in addition to
    # the service checks: one active/approved request per student code and one
    # pending request per email.
    op.create_index(
        "uq_registration_requests_active_student_code",
        "registration_requests",
        ["student_code"],
        unique=True,
        postgresql_where=sa.text("status IN ('pending', 'approved')"),
    )
    op.create_index(
        "uq_registration_requests_pending_email",
        "registration_requests",
        ["email"],
        unique=True,
        postgresql_where=sa.text("status = 'pending'"),
    )

    # --- otp_codes retention index ---------------------------------------
    op.create_index(
        "ix_otp_codes_created_at",
        "otp_codes",
        ["created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_otp_codes_created_at",
        table_name="otp_codes",
    )
    op.drop_index(
        "uq_registration_requests_pending_email",
        table_name="registration_requests",
    )
    op.drop_index(
        "uq_registration_requests_active_student_code",
        table_name="registration_requests",
    )
    op.drop_index(
        "ix_registration_requests_email",
        table_name="registration_requests",
    )
    op.drop_index(
        "ix_registration_requests_student_code",
        table_name="registration_requests",
    )
    op.drop_index(
        "ix_registration_requests_status",
        table_name="registration_requests",
    )
    op.drop_table("registration_requests")

    op.drop_constraint(
        "ck_student_applications_outcome_role",
        "student_applications",
        type_="check",
    )
    op.drop_constraint(
        "student_applications_outcome_recorded_by_advisor_id_fkey",
        "student_applications",
        type_="foreignkey",
    )
    op.drop_column("student_applications", "outcome_recorded_by_advisor_id")
    op.drop_column("student_applications", "outcome_recorded_by_role")
