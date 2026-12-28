"""Import the student roster from a CSV file into the current academic year (R3 step 1).

The department has not sent its real file yet, so the columns are ours and may
change (see ``roster_sample.csv``):

    student_code,first_name,last_name,first_name_en,last_name_en,email

Safe by default
---------------
* Without ``--apply`` it only reports what it would do (dry run).
* One bad row stops the whole file: nothing is written until every row is good.
* A student ID already in this year's roster is skipped; no record is ever updated.
* Save the file as "CSV UTF-8".

Usage (from ``backend/``)::

    python scripts/import_roster.py scripts/roster_sample.csv            # dry run
    python scripts/import_roster.py roster.csv --apply
"""
from __future__ import annotations

import argparse
import csv
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import func  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.core import email_domains  # noqa: E402
from app.core.academic_year import current_academic_year  # noqa: E402
from app.models.student import Student  # noqa: E402
from app.models.user import User  # noqa: E402
from app.models.user_role import UserRole  # noqa: E402
from app.services.audit_service import record_audit  # noqa: E402

REQUIRED = ("student_code", "first_name", "last_name", "email")
OPTIONAL = ("first_name_en", "last_name_en")


@dataclass
class Report:
    created: list[str] = field(default_factory=list)
    skipped: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


def read_rows(path: Path) -> list[dict]:
    with open(path, encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        missing = [name for name in REQUIRED if name not in (reader.fieldnames or [])]
        if missing:
            raise ValueError(f"the file has no column: {', '.join(missing)}")
        return list(reader)


def _problem(values: dict) -> str | None:
    if not re.fullmatch(r"\d{13}", values["student_code"]):
        return "student_code must be 13 digits"
    if not values["first_name"] or not values["last_name"]:
        return "first_name and last_name are required"
    if any(len(values[name]) > 100 for name in ("first_name", "last_name", *OPTIONAL)):
        return "a name is longer than 100 characters"
    if len(values["email"]) > 255 or not email_domains.is_allowed(values["email"]):
        return "email must be a university address"
    return None


def import_roster(db: Session, rows: list[dict], *, apply: bool) -> Report:
    year = current_academic_year(db)
    if year is None:
        return Report(errors=["no academic year is marked as current"])

    report, new, codes, emails = Report(), [], set(), set()
    # Line 1 of the file is the header.
    for line, raw in enumerate(rows, start=2):
        values = {name: (raw.get(name) or "").strip() for name in (*REQUIRED, *OPTIONAL)}
        values["email"] = values["email"].lower()
        code, email = values["student_code"], values["email"]
        problem = _problem(values)
        if problem is None and code in codes:
            problem = "this student_code is already on an earlier line"
        if problem is None and email in emails:
            problem = "this email is already on an earlier line"
        codes.add(code)
        emails.add(email)
        if problem is None:
            on_roster = db.query(Student.id).filter(
                Student.student_id == code, Student.academic_year_id == year.year_id
            )
            if on_roster.first() is not None:
                report.skipped.append(code)
                continue
            if (
                db.query(User.user_id).filter(func.lower(User.email) == email).first() is not None
                or db.query(Student.id).filter(
                    func.lower(Student.email) == email, Student.academic_year_id == year.year_id
                ).first() is not None
            ):
                problem = "this email already belongs to someone"
        if problem:
            report.errors.append(f"line {line}: {problem}")
        else:
            new.append(values)

    if report.errors:
        return report
    report.created = [values["student_code"] for values in new]
    if not apply or not new:
        return report

    for values in new:
        user = User(user_id=uuid4(), email=values["email"], role="student", is_active=True, status="active")
        db.add(user)
        db.flush()
        db.add(UserRole(user_id=user.user_id, role="student"))
        db.add(
            Student(
                student_id=values["student_code"],
                academic_year_id=year.year_id,
                user_id=user.user_id,
                email=values["email"],
                first_name=values["first_name"],
                last_name=values["last_name"],
                first_name_en=values["first_name_en"] or None,
                last_name_en=values["last_name_en"] or None,
                is_active=True,
            )
        )
    db.commit()
    record_audit(
        db, None, None, "roster.import",
        details={"created": len(report.created), "skipped": len(report.skipped)},
    )
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("file", type=Path, help="CSV UTF-8 file")
    parser.add_argument("--apply", action="store_true", help="write the records (default is a dry run)")
    args = parser.parse_args(argv)

    from app.database import SessionLocal

    db = SessionLocal()
    try:
        url = db.get_bind().url
        print(f"database : {url.host}/{url.database}")
        report = import_roster(db, read_rows(args.file), apply=args.apply)
    except (OSError, UnicodeDecodeError, ValueError) as error:
        print(f"stopped  : {error}")
        return 2
    finally:
        db.close()

    for message in report.errors:
        print(f"error    : {message}")
    if report.errors:
        print("stopped  : nothing was written.")
        return 1
    print(f"{'created' if args.apply else 'would add'} : {len(report.created)}")
    print(f"skipped  : {len(report.skipped)} (already on this year's roster)")
    if not args.apply:
        print("dry run  : nothing written. Add --apply to write.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
