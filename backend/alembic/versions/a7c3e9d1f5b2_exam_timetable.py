"""exam rooms, rounds, sessions, committees, slots and exam files

Revision ID: a7c3e9d1f5b2
Revises: f4b9c2e7a1d8
Create Date: 2027-01-01 00:00:00.000000

Module 8a (R2, R8, R12). NOT run on CIS_CWIE Hub: that needs Night's own
approval, after a backup.

Only adds. The old ``examinations`` table is left as it is. No rounds are
seeded while question 12 of the module 8 plan is open. Downgrade stops while
any exam data or a changed exam setting exists.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "a7c3e9d1f5b2"
down_revision: Union[str, Sequence[str], None] = "f4b9c2e7a1d8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# In the order they are created.
TABLES = ("rooms", "examination_rounds", "exam_sessions", "exam_committees", "exam_slots", "exam_documents")


def _refuse(condition: str, why: str) -> None:
    op.execute(
        f"DO $$ BEGIN IF EXISTS ({condition}) THEN "
        f"RAISE EXCEPTION 'a7c3e9d1f5b2 cannot be downgraded: {why}'; END IF; END $$"
    )


def _id(name: str) -> sa.Column:
    return sa.Column(name, postgresql.UUID(as_uuid=True), server_default=sa.text("gen_random_uuid()"),
                     nullable=False)


def _uuid(name: str, nullable: bool = False) -> sa.Column:
    return sa.Column(name, postgresql.UUID(as_uuid=True), nullable=nullable)


def _stamp(name: str) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def _table(name: str, *items) -> None:
    op.create_table(name, *items)
    # The API is the only way in; PostgREST gets nothing (no policy).
    op.execute(f"ALTER TABLE {name} ENABLE ROW LEVEL SECURITY")


def upgrade() -> None:
    # Lets one index hold "same room" and "overlapping time" together. Supabase keeps
    # extensions in their own schema; a plain database has no such schema.
    op.execute(
        "DO $$ BEGIN "
        "IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'extensions') THEN "
        "CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions; "
        "ELSE CREATE EXTENSION IF NOT EXISTS btree_gist; END IF; END $$"
    )

    _table(
        "rooms",
        _id("room_id"),
        sa.Column("room_code", sa.String(50), nullable=False),
        sa.Column("building", sa.String(255)),
        sa.Column("capacity", sa.Integer()),
        sa.Column("equipment", sa.Text()),
        sa.Column("is_online", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("meeting_url", sa.String(500)),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        _stamp("created_at"),
        _stamp("updated_at"),
        sa.PrimaryKeyConstraint("room_id", name="rooms_pkey"),
        sa.CheckConstraint("capacity > 0", name="ck_rooms_capacity"),
        sa.CheckConstraint("is_online OR capacity IS NOT NULL", name="ck_rooms_capacity_given"),
        sa.CheckConstraint("NOT is_online OR meeting_url IS NOT NULL", name="ck_rooms_online_link"),
    )
    op.create_index("uq_rooms_room_code", "rooms", [sa.text("lower(room_code)")], unique=True)

    _table(
        "examination_rounds",
        _id("round_id"),
        _uuid("academic_year_id"),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("round_order", sa.Integer(), nullable=False),
        _stamp("created_at"),
        _stamp("updated_at"),
        sa.PrimaryKeyConstraint("round_id", name="examination_rounds_pkey"),
        sa.ForeignKeyConstraint(["academic_year_id"], ["academic_years.year_id"],
                                name="examination_rounds_academic_year_id_fkey"),
        sa.CheckConstraint("round_order > 0", name="ck_examination_rounds_order"),
        sa.UniqueConstraint("academic_year_id", "round_order", name="uq_examination_rounds_year_order"),
    )

    _table(
        "exam_sessions",
        _id("exam_session_id"),
        _uuid("examination_round_id"),
        _uuid("room_id"),
        sa.Column("exam_date", sa.Date(), nullable=False),
        sa.Column("start_time", sa.Time(), nullable=False),
        sa.Column("end_time", sa.Time(), nullable=False),
        sa.Column("status", sa.String(20), server_default="draft", nullable=False),
        sa.Column("published_at", sa.DateTime(timezone=True)),
        sa.Column("cancel_reason", sa.Text()),
        _stamp("created_at"),
        _stamp("updated_at"),
        sa.PrimaryKeyConstraint("exam_session_id", name="exam_sessions_pkey"),
        sa.ForeignKeyConstraint(["examination_round_id"], ["examination_rounds.round_id"],
                                name="exam_sessions_examination_round_id_fkey"),
        sa.ForeignKeyConstraint(["room_id"], ["rooms.room_id"], name="exam_sessions_room_id_fkey"),
        sa.CheckConstraint("end_time > start_time", name="ck_exam_sessions_time"),
        sa.CheckConstraint("status IN ('draft', 'published', 'cancelled')", name="ck_exam_sessions_status"),
        sa.CheckConstraint("status <> 'published' OR published_at IS NOT NULL", name="ck_exam_sessions_published"),
        sa.CheckConstraint("status <> 'cancelled' OR cancel_reason IS NOT NULL", name="ck_exam_sessions_cancelled"),
        sa.UniqueConstraint("exam_session_id", "examination_round_id", name="uq_exam_sessions_id_round"),
    )
    op.execute(
        "ALTER TABLE exam_sessions ADD CONSTRAINT ex_exam_sessions_room_overlap EXCLUDE USING gist "
        "(room_id WITH =, tsrange(exam_date + start_time, exam_date + end_time) WITH &&) "
        "WHERE (status <> 'cancelled')"
    )
    op.create_index("ix_exam_sessions_examination_round_id", "exam_sessions", ["examination_round_id"])
    op.create_index("ix_exam_sessions_room_id", "exam_sessions", ["room_id"])
    op.create_index("ix_exam_sessions_exam_date", "exam_sessions", ["exam_date"])

    _table(
        "exam_committees",
        _id("committee_id"),
        _uuid("exam_session_id"),
        _uuid("user_id"),
        sa.Column("committee_role", sa.String(10), nullable=False),
        _stamp("assigned_at"),
        sa.Column("removed_at", sa.DateTime(timezone=True)),
        sa.Column("removed_reason", sa.Text()),
        _uuid("removed_by", nullable=True),
        sa.PrimaryKeyConstraint("committee_id", name="exam_committees_pkey"),
        sa.ForeignKeyConstraint(["exam_session_id"], ["exam_sessions.exam_session_id"],
                                name="exam_committees_exam_session_id_fkey", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.user_id"], name="exam_committees_user_id_fkey"),
        sa.ForeignKeyConstraint(["removed_by"], ["users.user_id"], name="exam_committees_removed_by_fkey",
                                ondelete="SET NULL"),
        sa.CheckConstraint("committee_role IN ('chair', 'member')", name="ck_exam_committees_role"),
        sa.CheckConstraint(
            "(removed_at IS NULL AND removed_reason IS NULL) OR "
            "(removed_at IS NOT NULL AND removed_reason IS NOT NULL)",
            name="ck_exam_committees_removed",
        ),
    )
    op.create_index("uq_exam_committees_active_user", "exam_committees", ["exam_session_id", "user_id"],
                    unique=True, postgresql_where=sa.text("removed_at IS NULL"))
    op.create_index("uq_exam_committees_one_chair", "exam_committees", ["exam_session_id"], unique=True,
                    postgresql_where=sa.text("removed_at IS NULL AND committee_role = 'chair'"))
    op.create_index("ix_exam_committees_exam_session_id", "exam_committees", ["exam_session_id"])
    op.create_index("ix_exam_committees_user_id", "exam_committees", ["user_id"])
    op.create_index("ix_exam_committees_removed_by", "exam_committees", ["removed_by"])

    _table(
        "exam_slots",
        _id("slot_id"),
        _uuid("exam_session_id"),
        _uuid("examination_round_id"),
        _uuid("internship_id"),
        sa.Column("start_time", sa.Time(), nullable=False),
        sa.Column("end_time", sa.Time(), nullable=False),
        sa.Column("status", sa.String(20), server_default="scheduled", nullable=False),
        sa.Column("cancel_reason", sa.Text()),
        _stamp("created_at"),
        _stamp("updated_at"),
        sa.PrimaryKeyConstraint("slot_id", name="exam_slots_pkey"),
        sa.ForeignKeyConstraint(
            ["exam_session_id", "examination_round_id"],
            ["exam_sessions.exam_session_id", "exam_sessions.examination_round_id"],
            name="exam_slots_session_round_fkey", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["internship_id"], ["internships.internship_id"],
                                name="exam_slots_internship_id_fkey"),
        sa.CheckConstraint("end_time > start_time", name="ck_exam_slots_time"),
        sa.CheckConstraint("status IN ('scheduled', 'cancelled')", name="ck_exam_slots_status"),
        sa.CheckConstraint("status <> 'cancelled' OR cancel_reason IS NOT NULL", name="ck_exam_slots_cancelled"),
    )
    op.execute(
        "ALTER TABLE exam_slots ADD CONSTRAINT ex_exam_slots_overlap EXCLUDE USING gist "
        "(exam_session_id WITH =, tsrange(DATE '2000-01-01' + start_time, DATE '2000-01-01' + end_time) WITH &&) "
        "WHERE (status <> 'cancelled')"
    )
    op.create_index("uq_exam_slots_internship_round", "exam_slots", ["internship_id", "examination_round_id"],
                    unique=True, postgresql_where=sa.text("status <> 'cancelled'"))
    op.create_index("ix_exam_slots_exam_session_id", "exam_slots", ["exam_session_id", "examination_round_id"])
    op.create_index("ix_exam_slots_internship_id", "exam_slots", ["internship_id"])

    _table(
        "exam_documents",
        _id("document_id"),
        _uuid("slot_id"),
        sa.Column("file_path", sa.String(500), nullable=False),
        sa.Column("file_name", sa.String(255), nullable=False),
        _stamp("uploaded_at"),
        sa.PrimaryKeyConstraint("document_id", name="exam_documents_pkey"),
        sa.ForeignKeyConstraint(["slot_id"], ["exam_slots.slot_id"], name="exam_documents_slot_id_fkey",
                                ondelete="CASCADE"),
    )
    op.create_index("ix_exam_documents_slot_id", "exam_documents", ["slot_id"])

    op.add_column("cwie_settings", sa.Column("exam_document_deadline_days", sa.Integer()))
    op.create_check_constraint("ck_cwie_settings_exam_document_deadline_days", "cwie_settings",
                               "exam_document_deadline_days >= 0")
    op.add_column("system_settings",
                  sa.Column("max_exam_upload_size_mb", sa.Integer(), server_default="25", nullable=False))
    op.create_check_constraint("ck_system_settings_exam_upload_size", "system_settings",
                               "max_exam_upload_size_mb BETWEEN 1 AND 1024")


def downgrade() -> None:
    for table in TABLES:
        _refuse(f"SELECT 1 FROM {table}", f"{table} holds rows")
    _refuse("SELECT 1 FROM cwie_settings WHERE exam_document_deadline_days IS NOT NULL",
            "an exam file deadline is set")
    _refuse("SELECT 1 FROM system_settings WHERE max_exam_upload_size_mb <> 25", "the exam file limit was changed")

    op.drop_constraint("ck_system_settings_exam_upload_size", "system_settings", type_="check")
    op.drop_column("system_settings", "max_exam_upload_size_mb")
    op.drop_constraint("ck_cwie_settings_exam_document_deadline_days", "cwie_settings", type_="check")
    op.drop_column("cwie_settings", "exam_document_deadline_days")
    # Dropping a table drops its indexes, constraints and row level security.
    for table in reversed(TABLES):
        op.drop_table(table)
    op.execute("DROP EXTENSION IF EXISTS btree_gist")
