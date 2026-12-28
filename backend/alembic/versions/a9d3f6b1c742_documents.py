"""document types, student documents and the resume kept per application

Revision ID: a9d3f6b1c742
Revises: e7a2c5f9b318
Create Date: 2026-12-28 00:00:00.000000

Module 5 (R8, R12, R38). Written with Night's approval (2026-12-28); running it
on CIS_CWIE Hub needs its own approval.

Only adds. The old documents table stays (it holds the profile resume).
Downgrade stops while any of the new tables or the new column holds data.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "a9d3f6b1c742"
down_revision: Union[str, Sequence[str], None] = "e7a2c5f9b318"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _uuid(name: str, **kw) -> sa.Column:
    return sa.Column(name, postgresql.UUID(as_uuid=True), **kw)


def _key(name: str) -> sa.Column:
    return _uuid(name, primary_key=True, server_default=sa.text("gen_random_uuid()"))


def _time(name: str) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now())


def _fk(column: str, target: str, ondelete: str = "RESTRICT") -> sa.ForeignKeyConstraint:
    return sa.ForeignKeyConstraint(
        [column], [target], name=f"student_documents_{column}_fkey", ondelete=ondelete
    )


def upgrade() -> None:
    op.create_table(
        "document_types",
        _key("document_type_id"),
        sa.Column("name", sa.String(150), nullable=False),
        sa.Column("description", sa.Text()),
        sa.Column("kind", sa.String(10), nullable=False, server_default="upload"),
        sa.Column("is_required", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("template_path", sa.String(500)),
        sa.Column("template_name", sa.String(255)),
        _time("created_at"),
        _time("updated_at"),
        sa.CheckConstraint("kind IN ('upload', 'template')", name="ck_document_types_kind"),
        sa.CheckConstraint(
            "NOT (kind = 'template' AND is_required)", name="ck_document_types_template_optional"
        ),
        sa.CheckConstraint(
            "(template_path IS NULL) = (template_name IS NULL)", name="ck_document_types_template_pair"
        ),
    )
    op.create_index("uq_document_types_name", "document_types", [sa.text("lower(name)")], unique=True)

    op.create_table(
        "student_documents",
        _key("document_id"),
        sa.Column("student_id", sa.Integer(), nullable=False),
        _uuid("document_type_id", nullable=False),
        _uuid("academic_year_id", nullable=False),
        sa.Column("file_path", sa.String(500), nullable=False),
        sa.Column("status", sa.String(10), nullable=False, server_default="submitted"),
        _time("uploaded_at"),
        _uuid("reviewed_by"),
        sa.Column("review_comment", sa.Text()),
        sa.Column("reviewed_at", sa.DateTime(timezone=True)),
        _fk("student_id", "students.id"),
        _fk("document_type_id", "document_types.document_type_id"),
        _fk("academic_year_id", "academic_years.year_id"),
        _fk("reviewed_by", "users.user_id", "SET NULL"),
        sa.UniqueConstraint("student_id", "document_type_id", name="uq_student_documents_student_type"),
        sa.CheckConstraint(
            "status IN ('submitted', 'approved', 'rejected')", name="ck_student_documents_status"
        ),
        sa.CheckConstraint(
            "status <> 'rejected' OR review_comment IS NOT NULL", name="ck_student_documents_reject_comment"
        ),
        sa.CheckConstraint(
            "(status = 'submitted') = (reviewed_at IS NULL)", name="ck_student_documents_reviewed"
        ),
    )
    # student_id is covered by the unique constraint.
    for column in ("document_type_id", "academic_year_id", "status", "reviewed_by"):
        op.create_index(f"ix_student_documents_{column}", "student_documents", [column])

    op.add_column("student_applications", sa.Column("resume_path", sa.String(500)))

    # Reached only through the backend, like every other table.
    op.execute("ALTER TABLE document_types ENABLE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE student_documents ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.execute(
        "DO $$ BEGIN IF EXISTS (SELECT 1 FROM document_types) OR EXISTS (SELECT 1 FROM student_documents) "
        "OR EXISTS (SELECT 1 FROM student_applications WHERE resume_path IS NOT NULL) THEN "
        "RAISE EXCEPTION 'a9d3f6b1c742 cannot be downgraded: there are document types, student documents "
        "or application resumes the older schema cannot hold'; END IF; END $$"
    )
    op.drop_column("student_applications", "resume_path")
    op.drop_table("student_documents")
    op.drop_table("document_types")
