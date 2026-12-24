"""Roster import from a CSV file (R3 step 1, test format until the department sends one)."""
from __future__ import annotations

from pathlib import Path

from app.models.audit_log import AuditLog
from app.models.student import Student
from app.models.user import User
from app.models.user_role import UserRole
from scripts.import_roster import import_roster, read_rows
from tests.test_registration_review import YEAR, ReviewBase

SAMPLE = Path(__file__).resolve().parent.parent / "scripts" / "roster_sample.csv"


def row(**changes):
    values = {
        "student_code": "6799999900009",
        "first_name": "ทดสอบ",
        "last_name": "นำเข้า",
        "first_name_en": "Test",
        "last_name_en": "Import",
        "email": "s6799999900009@email.kmutnb.ac.th",
    }
    return {**values, **changes}


class ImportRosterTests(ReviewBase):
    def run_import(self, rows, *, apply=True):
        db = self.Session()
        try:
            return import_roster(db, rows, apply=apply)
        finally:
            db.close()

    def test_a_new_row_gets_an_account_and_a_student_record_that_is_not_registered(self):
        report = self.run_import([row(email=" S6799999900009@EMAIL.kmutnb.ac.th ")])
        self.assertEqual((report.created, report.skipped, report.errors), (["6799999900009"], [], []))
        user = self.row(User, email="s6799999900009@email.kmutnb.ac.th")
        self.assertEqual((user.role, user.is_active, user.status), ("student", True, "active"))
        self.assertEqual(self.row(UserRole, user_id=user.user_id).role, "student")
        student = self.row(Student, student_id="6799999900009")
        self.assertEqual(
            (student.user_id, student.email, student.first_name, student.last_name_en, student.academic_year_id,
             student.eligibility_status),
            (user.user_id, user.email, "ทดสอบ", "Import", YEAR, "not_registered"),
        )
        self.assertIsNotNone(self.row(AuditLog, action_code="roster.import"))

    def test_the_default_is_a_dry_run(self):
        before = self.count(Student), self.count(User)
        report = self.run_import([row()], apply=False)
        self.assertEqual(report.created, ["6799999900009"])
        self.assertEqual((self.count(Student), self.count(User)), before)

    def test_running_the_same_file_twice_changes_nothing(self):
        self.run_import([row()])
        before = self.count(Student), self.count(User)
        report = self.run_import([row()])
        self.assertEqual((report.created, report.skipped), ([], ["6799999900009"]))
        self.assertEqual((self.count(Student), self.count(User)), before)

    def test_one_bad_row_stops_the_whole_file(self):
        good = row()
        bad = {
            "student code": row(student_code="123", email="a@email.kmutnb.ac.th"),
            "name": row(student_code="6799999900001", first_name="  ", email="b@email.kmutnb.ac.th"),
            "domain": row(student_code="6799999900002", email="c@gmail.com"),
            "address already used": row(student_code="6799999900003", email="staff@email.kmutnb.ac.th"),
            "code twice in the file": row(email="d@email.kmutnb.ac.th"),
            "address twice in the file": row(student_code="6799999900004"),
        }
        before = self.count(Student), self.count(User)
        for name, other in bad.items():
            with self.subTest(name):
                report = self.run_import([good, other])
                self.assertEqual(report.created, [])
                self.assertEqual(len(report.errors), 1, report.errors)
                self.assertTrue(report.errors[0].startswith("line 3:"), report.errors)
                self.assertEqual((self.count(Student), self.count(User)), before)

    def test_the_sample_file_is_accepted(self):
        report = self.run_import(read_rows(SAMPLE), apply=False)
        self.assertEqual((len(report.created), report.errors), (3, []))
