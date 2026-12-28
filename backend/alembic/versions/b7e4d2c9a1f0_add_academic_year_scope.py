"""add academic-year scope for students and mentors

Revision ID: b7e4d2c9a1f0
Revises: 7a1f3c9d2e40
Create Date: 2026-12-05 00:00:00.000000

Students and mentors become year-scoped (one row per academic year). Staff,
admin and advisor stay master data and are not touched.

Existing student/mentor rows are attached to a seeded current academic year
(2569 / 2026, semester 1). The old per-person unique constraints are replaced
by per-person-per-year constraints so the next year can import the same
person without touching the previous year's row.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "b7e4d2c9a1f0"
down_revision: Union[str, Sequence[str], None] = "7a1f3c9d2e40"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


SEED_YEAR_BE = 2569
SEED_YEAR_CE = 2026
SEED_SEMESTER = 1


def upgrade() -> None:
    """Create academic_years and scope students / mentors by year."""
    op.create_table(
        "academic_years",
        sa.Column(
            "year_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("year_be", sa.Integer(), nullable=False),
        sa.Column("year_ce", sa.Integer(), nullable=False),
        sa.Column(
            "semester",
            sa.SmallInteger(),
            nullable=False,
            server_default="1",
        ),
        sa.Column(
            "is_current",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.PrimaryKeyConstraint("year_id", name="academic_years_pkey"),
        sa.UniqueConstraint("year_be", name="uq_academic_years_year_be"),
    )
    op.create_index(
        "uq_academic_years_one_current",
        "academic_years",
        ["is_current"],
        unique=True,
        postgresql_where=sa.text("is_current"),
    )

    # One current academic year for existing data.
    op.execute(
        sa.text(
            """
            INSERT INTO academic_years (year_be, year_ce, semester, is_current)
            SELECT :year_be, :year_ce, :semester, true
            WHERE NOT EXISTS (
                SELECT 1 FROM academic_years WHERE is_current
            )
            """
        ).bindparams(
            year_be=SEED_YEAR_BE,
            year_ce=SEED_YEAR_CE,
            semester=SEED_SEMESTER,
        )
    )

    # --- students ---------------------------------------------------------
    op.add_column(
        "students",
        sa.Column(
            "academic_year_id",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
    )
    op.execute(
        sa.text(
            "UPDATE students SET academic_year_id = ("
            "SELECT year_id FROM academic_years WHERE is_current "
            "ORDER BY year_be DESC LIMIT 1) "
            "WHERE academic_year_id IS NULL"
        )
    )
    op.alter_column(
        "students",
        "academic_year_id",
        existing_type=postgresql.UUID(as_uuid=True),
        nullable=False,
    )
    op.drop_constraint(
        "students_student_id_key", "students", type_="unique"
    )
    op.drop_constraint(
        "students_user_id_key", "students", type_="unique"
    )
    op.drop_index("ix_students_email", table_name="students")
    op.create_index(
        "ix_students_email", "students", ["email"], unique=False
    )
    op.create_unique_constraint(
        "uq_students_student_id_academic_year",
        "students",
        ["student_id", "academic_year_id"],
    )
    op.create_unique_constraint(
        "uq_students_user_id_academic_year",
        "students",
        ["user_id", "academic_year_id"],
    )
    op.create_foreign_key(
        "students_academic_year_id_fkey",
        "students",
        "academic_years",
        ["academic_year_id"],
        ["year_id"],
        ondelete="RESTRICT",
    )
    op.create_index(
        "ix_students_academic_year_id",
        "students",
        ["academic_year_id"],
        unique=False,
    )

    # --- mentors ----------------------------------------------------------
    op.add_column(
        "mentors",
        sa.Column(
            "academic_year_id",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
    )
    op.execute(
        sa.text(
            "UPDATE mentors SET academic_year_id = ("
            "SELECT year_id FROM academic_years WHERE is_current "
            "ORDER BY year_be DESC LIMIT 1) "
            "WHERE academic_year_id IS NULL"
        )
    )
    op.alter_column(
        "mentors",
        "academic_year_id",
        existing_type=postgresql.UUID(as_uuid=True),
        nullable=False,
    )
    op.drop_constraint(
        "mentors_user_id_key", "mentors", type_="unique"
    )
    op.create_unique_constraint(
        "uq_mentors_user_id_academic_year",
        "mentors",
        ["user_id", "academic_year_id"],
    )
    op.create_foreign_key(
        "mentors_academic_year_id_fkey",
        "mentors",
        "academic_years",
        ["academic_year_id"],
        ["year_id"],
        ondelete="RESTRICT",
    )
    op.create_index(
        "ix_mentors_academic_year_id",
        "mentors",
        ["academic_year_id"],
        unique=False,
    )


def downgrade() -> None:
    """Remove the year scope and restore per-person uniqueness.

    Refuses to run when the same person already exists in more than one
    academic year, because restoring the old unique constraints would either
    fail or silently drop history.
    """
    if not op.get_context().as_sql:
        bind = op.get_bind()
        duplicates = bind.execute(
            sa.text(
                """
                SELECT 'students.student_id' AS scope
                FROM students
                WHERE student_id IS NOT NULL
                GROUP BY student_id
                HAVING count(*) > 1
                UNION ALL
                SELECT 'students.user_id'
                FROM students
                WHERE user_id IS NOT NULL
                GROUP BY user_id
                HAVING count(*) > 1
                UNION ALL
                SELECT 'mentors.user_id'
                FROM mentors
                GROUP BY user_id
                HAVING count(*) > 1
                LIMIT 1
                """
            )
        ).first()
        if duplicates is not None:
            raise RuntimeError(
                "Cannot downgrade: duplicate rows exist across academic years "
                f"({duplicates[0]}). Remove the extra year rows first."
            )

    op.drop_index("ix_mentors_academic_year_id", table_name="mentors")
    op.drop_constraint(
        "mentors_academic_year_id_fkey", "mentors", type_="foreignkey"
    )
    op.drop_constraint(
        "uq_mentors_user_id_academic_year", "mentors", type_="unique"
    )
    op.drop_column("mentors", "academic_year_id")
    op.create_unique_constraint(
        "mentors_user_id_key", "mentors", ["user_id"]
    )

    op.drop_index("ix_students_academic_year_id", table_name="students")
    op.drop_constraint(
        "students_academic_year_id_fkey", "students", type_="foreignkey"
    )
    op.drop_constraint(
        "uq_students_user_id_academic_year", "students", type_="unique"
    )
    op.drop_constraint(
        "uq_students_student_id_academic_year", "students", type_="unique"
    )
    op.drop_index("ix_students_email", table_name="students")
    op.create_index(
        "ix_students_email", "students", ["email"], unique=True
    )
    op.drop_column("students", "academic_year_id")
    op.create_unique_constraint(
        "students_user_id_key", "students", ["user_id"]
    )
    op.create_unique_constraint(
        "students_student_id_key", "students", ["student_id"]
    )

    op.drop_index(
        "uq_academic_years_one_current", table_name="academic_years"
    )
    op.drop_table("academic_years")
