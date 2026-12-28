"""registration without sign-in: the request carries what was typed

Revision ID: f3a9c6d2b815
Revises: e1f4b8c26a97
Create Date: 2026-12-20 00:00:00.000000

R25 (approved by Night, 2026-12-20):

* ``student_registrations`` gains ``email``, ``student_code``, ``first_name``
  and ``last_name``: what the sender typed. Existing rows are filled from the
  student they point to.
* ``student_row_id`` may be NULL: the typed student ID can be on no roster.
* The "one waiting request per student" unique index is dropped: without a
  sign-in it would let anyone block the real student. Waiting rows with the
  same ID or address are flagged in the staff queue instead.

Downgrade refuses, rather than deleting requests, while a row has no student or
two requests of one student are waiting.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f3a9c6d2b815"
down_revision: Union[str, Sequence[str], None] = "e1f4b8c26a97"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TABLE = "student_registrations"
TYPED = (("email", 255), ("student_code", 13), ("first_name", 100), ("last_name", 100))


def upgrade() -> None:
    for name, length in TYPED:
        op.add_column(TABLE, sa.Column(name, sa.String(length=length), nullable=True))
    op.execute(
        f"""
        UPDATE {TABLE} AS r
        SET email = lower(s.email), student_code = left(s.student_id, 13),
            first_name = s.first_name, last_name = s.last_name
        FROM students AS s
        WHERE s.id = r.student_row_id
        """
    )
    for name, _ in TYPED:
        op.alter_column(TABLE, name, nullable=False)
    op.create_index(f"ix_{TABLE}_email", TABLE, ["email"])
    op.drop_index("uq_student_registrations_waiting", table_name=TABLE)
    op.alter_column(TABLE, "student_row_id", existing_type=sa.Integer(), nullable=True)


def downgrade() -> None:
    # Both statements fail on their own when the data no longer fits, and the
    # migration runs in one transaction, so nothing is half undone.
    op.alter_column(TABLE, "student_row_id", existing_type=sa.Integer(), nullable=False)
    op.create_index(
        "uq_student_registrations_waiting",
        TABLE,
        ["student_row_id", "academic_year_id"],
        unique=True,
        postgresql_where=sa.text("status = 'submitted'"),
    )
    op.drop_index(f"ix_{TABLE}_email", table_name=TABLE)
    for name, _ in reversed(TYPED):
        op.drop_column(TABLE, name)
