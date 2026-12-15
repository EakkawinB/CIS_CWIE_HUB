"""set the stored OTP policy to 5 minutes and a 10-minute lockout

Revision ID: b7d2f4a1c953
Revises: e959a5da0771
Create Date: 2026-12-15 00:00:00.000000

R18: a code lives 5 minutes (300 s) and a lockout lasts 10 minutes (600 s).
The backend now reads these from ``OTP_TTL_SECONDS`` / ``OTP_LOCK_SECONDS``
(``app/config.py``); this revision makes ``system_settings`` agree so the
sign-in screen, which shows the stored copy, tells the truth.

Data only, no schema change. A row is moved only while it still holds the old
default, so a value somebody set on purpose is never overwritten, and running
it twice changes nothing.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b7d2f4a1c953"
down_revision: Union[str, Sequence[str], None] = "e959a5da0771"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# column, value before (3 min / 15 min), value after (5 min / 10 min)
CHANGES = (
    ("otp_ttl_seconds", 180, 300),
    ("otp_lock_seconds", 900, 600),
)


def _move(old_index: int, new_index: int) -> None:
    for name, *values in CHANGES:
        old, new = values[old_index - 1], values[new_index - 1]
        op.alter_column(
            "system_settings",
            name,
            server_default=sa.text(str(new)),
        )
        op.execute(
            sa.text(
                f"UPDATE system_settings SET {name} = :new "
                f"WHERE {name} = :old"
            ).bindparams(new=new, old=old)
        )


def upgrade() -> None:
    _move(1, 2)


def downgrade() -> None:
    _move(2, 1)
