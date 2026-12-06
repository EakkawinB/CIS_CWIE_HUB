"""Compare old-column values in the pre-upgrade backup with the live table.

The three pending migrations only add columns / tables, so every pre-existing
column must keep exactly the same values. This script reads the ``COPY`` block
for a table out of the pre-upgrade data backup and replays the same column
projection against the live database, then compares the two CSV payloads.
"""

from __future__ import annotations

import gzip
import io
import sys
from pathlib import Path

import psycopg2

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.core.db_url import get_database_url  # noqa: E402

BACKUP = BACKEND_DIR / "backups" / "pre_upgrade_b7e5f1c9d230_data.sql.gz"

COLUMNS = {
    "mentors": [
        "mentor_id",
        "user_id",
        "first_name",
        "last_name",
        "phone",
        "created_at",
        "updated_at",
        "academic_year_id",
    ],
    "student_applications": [
        "application_id",
        "student_id",
        "position_id",
        "status",
        "interview_at",
        "interview_channel",
        "interview_location",
        "interview_details",
        "interview_attended",
        "interview_completed_at",
        "rejection_reason",
        "outcome_recorded_by",
        "outcome_recorded_at",
        "applied_at",
        "created_at",
        "updated_at",
    ],
}


def backup_block(table: str) -> str:
    lines = gzip.open(BACKUP, "rt", encoding="utf-8").read().splitlines()
    start = f'COPY public."{table}" FROM stdin WITH CSV;'
    collected: list[str] = []
    inside = False
    for line in lines:
        if not inside and line.strip() == start:
            inside = True
            continue
        if inside:
            if line == "\\.":
                break
            collected.append(line)
    return "\n".join(collected)


def live_block(table: str) -> str:
    cols = ", ".join(f'"{c}"' for c in COLUMNS[table])
    conn = psycopg2.connect(get_database_url(), connect_timeout=20)
    try:
        with conn.cursor() as cur:
            buffer = io.StringIO()
            cur.copy_expert(
                f'COPY (SELECT {cols} FROM public."{table}" '
                f'ORDER BY 1) TO STDOUT WITH CSV',
                buffer,
            )
        conn.rollback()
    finally:
        conn.close()
    return buffer.getvalue().rstrip("\n")


def main() -> int:
    ok = True
    for table in COLUMNS:
        old = "\n".join(sorted(backup_block(table).splitlines()))
        new = "\n".join(sorted(live_block(table).splitlines()))
        rows = len([line for line in old.splitlines() if line])
        same = old == new
        ok = ok and same
        print(f"{table:<24} rows={rows:<4} " f"{'IDENTICAL' if same else 'DIFFERENT'}")
        if not same:
            print("  --- backup ---")
            print(old)
            print("  --- live ---")
            print(new)
    print("\nRESULT:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
