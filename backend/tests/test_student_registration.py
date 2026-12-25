"""The public registration form (R25): GET and POST /public/registration.

No sign-in and no OTP. Offline: in-memory SQLite, a fake Redis and a fake Storage.
"""

import unittest
from unittest.mock import AsyncMock, patch

from app.models.academic_year import AcademicYear
from app.models.cwie_setting import CwieSetting
from app.models.student import Student
from app.models.student_registration import StudentRegistration
from app.models.system_setting import SystemSetting
from app.models.user import User
from app.routers import student_registration as router_module
from app.services import student_registration_service as service
from tests.session_helpers import *  # noqa: F401,F403
from tests.session_helpers import Base2b

YEAR = UUID("e0000000-0000-4000-8000-000000000001")
PDF = b"%PDF-1.7\n" + b"x" * 200
URL = "/public/registration"
# On the roster below.
EMAIL = "s6704062600001@email.kmutnb.ac.th"
CODE = "6704062600001"


class RegistrationBase(Base2b):
    opens_in = -timedelta(days=1)
    closes_in = timedelta(days=1)
    min_gpax = 2.25
    min_credits = 78

    def setUp(self):
        super().setUp()
        self.app.include_router(router_module.router)
        now = datetime.now(timezone.utc)
        db = self.Session()
        db.add(AcademicYear(year_id=YEAR, year_be=2569, year_ce=2026, semester=1, is_current=True,
                            created_at=now, updated_at=now))
        db.add(CwieSetting(
            cwie_setting_id=uuid4(), academic_year_id=YEAR, min_gpax=self.min_gpax,
            min_earned_credits=self.min_credits, max_earned_credits=110,
            registration_opens_at=None if self.opens_in is None else now + self.opens_in,
            registration_closes_at=None if self.closes_in is None else now + self.closes_in,
        ))
        db.add(Student(id=1, student_id=CODE, user_id=USER_ID, email=EMAIL, first_name="ภูมิ",
                       last_name="ใจดี", is_active=True, academic_year_id=YEAR))
        db.commit()
        db.close()

        self.uploads = []
        self.deleted = []
        for name, fake in (("upload_file", self.fake_upload), ("delete_file", self.deleted.append)):
            patcher = patch.object(service, name, side_effect=fake)
            patcher.start()
            self.addCleanup(patcher.stop)
        patcher = patch("app.core.rate_limit.get_redis", new=AsyncMock(return_value=self.redis))
        patcher.start()
        self.addCleanup(patcher.stop)

    def fake_upload(self, path, content, content_type, upsert=True):
        self.uploads.append({"path": path, "size": len(content), "type": content_type, "upsert": upsert})
        return path

    def post(self, content=PDF, name="transcript.pdf", mime="application/pdf", extra=None, **fields):
        data = {"email": EMAIL, "student_code": CODE, "first_name": "ภูมิ", "last_name": "ใจดี",
                "gpax": "3.42", "earned_credits": "96", **fields, **(extra or {})}
        files = None if content is None else {"transcript": (name, content, mime)}
        return self.client.post(URL, data=data, files=files)

    def rows(self):
        db = self.Session()
        try:
            return db.query(StudentRegistration).all()
        finally:
            db.close()

    def snapshot(self):
        """The student records, which only an approval may change."""
        db = self.Session()
        try:
            students = [(s.id, s.email, s.first_name, s.student_id, s.eligibility_status, s.gpax)
                        for s in db.query(Student).order_by(Student.id)]
            return students, db.query(User).count()
        finally:
            db.close()

    def assert_refused(self, response, code, status_code=422):
        self.assertEqual(response.status_code, status_code, response.text)
        self.assertEqual(response.json()["detail"]["code"], code)
        self.assertEqual(self.uploads, [])
        self.assertEqual(self.rows(), [])


class OpenWindowTests(RegistrationBase):
    def test_anyone_can_read_the_rules_of_the_form(self):
        body = self.client.get(URL).json()
        self.assertTrue(body["window"]["is_open"])
        self.assertEqual(body["rules"], {"min_gpax": 2.25, "min_earned_credits": 78, "max_earned_credits": 110})
        self.assertEqual(body["max_upload_mb"], 10)

    def test_a_request_is_stored_without_touching_the_student_records(self):
        before = self.snapshot()
        response = self.post(first_name="  สมชาย ", email="S6704062600001@Email.KMUTNB.ac.th")
        self.assertEqual(response.status_code, 201, response.text)
        [row] = self.rows()
        self.assertEqual((row.email, row.student_code, row.first_name, row.last_name, row.student_row_id),
                         (EMAIL, CODE, "สมชาย", "ใจดี", 1))
        self.assertEqual((row.status, row.academic_year_id), ("submitted", YEAR))
        self.assertEqual(self.snapshot(), before)

        [upload] = self.uploads
        self.assertEqual(row.transcript_path, upload["path"])
        self.assertTrue(upload["path"].startswith(f"registrations/{YEAR}/"), upload["path"])
        self.assertTrue(upload["path"].endswith(".pdf"))
        self.assertNotIn("transcript.pdf", upload["path"])  # never built from the sent name
        self.assertEqual((upload["type"], upload["upsert"]), ("application/pdf", False))

    def test_the_answer_does_not_say_whether_the_person_is_known(self):
        known = self.post().json()
        unknown = self.post(email="nobody@kmutnb.ac.th", student_code="6704062699999",
                            first_name="ใคร", last_name="ก็ได้").json()
        for body in (known, unknown):
            body.pop("submitted_at")
        self.assertEqual(known, unknown)
        self.assertEqual(sorted(known), ["checks", "earned_credits", "gpax", "max_upload_mb"])
        self.assertIsNone(self.rows()[1].student_row_id)

    def test_a_failed_rule_still_reaches_staff_with_a_flag(self):
        response = self.post(gpax="2.00", earned_credits="60")
        self.assertEqual(response.status_code, 201, response.text)
        self.assertEqual(
            response.json()["checks"],
            [{"rule": "min_earned_credits", "passed": False, "value": 60, "limit": 78},
             {"rule": "min_gpax", "passed": False, "value": 2.0, "limit": 2.25}],
        )
        self.assertFalse(self.rows()[0].auto_check_passed)

    def test_a_second_request_is_accepted_and_both_are_kept(self):
        # A unique rule here would let someone else block the real student.
        self.assertEqual(self.post().status_code, 201)
        self.assertEqual(self.post().status_code, 201)
        self.assertEqual(len(self.rows()), 2)

    def test_only_university_addresses(self):
        for email in ("a@gmail.com", "a@mail.kmutnb.ac.th", "a@email.kmutnb.ac.th.evil.com", "not-an-email", ""):
            with self.subTest(email=email):
                self.assert_refused(self.post(email=email), "email")

    def test_the_student_id_is_13_digits(self):
        for code in ("670406260000", "67040626000011", "670406260000a", ""):
            with self.subTest(code=code):
                self.assert_refused(self.post(student_code=code), "student_code")

    def test_names_are_required_and_capped(self):
        for field in ("first_name", "last_name"):
            for value in ("", "   ", "x" * 101, "a\nb"):
                with self.subTest(field=field, value=value[:5]):
                    self.assert_refused(self.post(**{field: value}), field)

    def test_bad_numbers_are_input_errors(self):
        cases = [("4.01", "96", "gpax"), ("3.123", "96", "gpax"), ("abc", "96", "gpax"), ("-1", "96", "gpax"),
                 ("3.00", "-1", "earned_credits"), ("3.00", "96.5", "earned_credits"),
                 ("3.00", "111", "credits_over_max")]
        for gpax, credits, code in cases:
            with self.subTest(gpax=gpax, credits=credits):
                self.assert_refused(self.post(gpax=gpax, earned_credits=credits), code)

    def test_the_transcript_is_required(self):
        self.assert_refused(self.post(content=None), "transcript_required")

    def test_only_a_real_pdf_is_accepted(self):
        cases = [
            {"name": "t.png", "mime": "image/png", "content": b"\x89PNG\r\n\x1a\n123"},
            {"name": "t.txt"},
            {"mime": "text/plain"},
            {"content": b"not a pdf"},
            {"content": b""},
        ]
        for case in cases:
            with self.subTest(**{k: str(v)[:20] for k, v in case.items()}):
                self.assert_refused(self.post(**case), "transcript_not_pdf")

    def test_other_fields_are_refused(self):
        self.assert_refused(self.post(extra={"status": "approved"}), "unknown_field")

    def test_the_size_limit_comes_from_the_system_settings(self):
        db = self.Session()
        db.add(SystemSetting(id=1, max_upload_size_mb=1))
        db.commit()
        db.close()
        head = b"%PDF-"
        # Just over the file limit, and far over the limit of the whole request.
        for size in (1024 * 1024 - len(head) + 1, 3 * 1024 * 1024):
            with self.subTest(size=size):
                self.assert_refused(self.post(content=head + b"x" * size), "transcript_too_large")
        exact = self.post(content=head + b"x" * (1024 * 1024 - len(head)))
        self.assertEqual(exact.status_code, 201, exact.text)

    def test_nothing_is_recorded_when_storage_fails(self):
        with patch.object(service, "upload_file", side_effect=RuntimeError("down")):
            response = self.post()
        self.assertEqual(response.status_code, 503)
        self.assertEqual(self.rows(), [])

    def test_the_uploaded_file_is_removed_when_the_row_cannot_be_saved(self):
        with patch("sqlalchemy.orm.Session.commit", side_effect=RuntimeError("db down")):
            with self.assertRaises(RuntimeError):
                self.post()
        self.assertEqual(self.deleted, [self.uploads[0]["path"]])


class LimitTests(RegistrationBase):
    def test_one_network_gets_thirty_tries_in_ten_minutes_by_default(self):
        fields = type(router_module.settings).model_fields
        self.assertEqual(fields["REGISTRATION_IP_LIMIT"].default, 30)
        self.assertEqual(fields["REGISTRATION_IP_WINDOW_SECONDS"].default, 600)

    def test_one_address_cannot_send_without_end(self):
        limit = router_module.settings.REGISTRATION_EMAIL_LIMIT
        for _ in range(limit):
            self.assertEqual(self.post().status_code, 201)
        response = self.post()
        self.assertEqual(response.status_code, 429)
        self.assertIn("retry-after", response.headers)
        self.assertEqual(len(self.uploads), limit)

    def test_one_network_address_cannot_send_without_end(self):
        with patch.object(router_module._IP_LIMITER, "limit", 2):
            for number in range(2):
                self.assertEqual(self.post(email=f"a{number}@kmutnb.ac.th").status_code, 201)
            self.assertEqual(self.post(email="a9@kmutnb.ac.th").status_code, 429)

    def test_without_redis_nothing_is_accepted(self):
        with patch("app.core.rate_limit.get_redis", new=AsyncMock(return_value=None)):
            response = self.post()
        self.assertEqual(response.status_code, 503)
        self.assertEqual(self.uploads, [])


class ClosedWindow:
    def assert_closed(self):
        self.assertFalse(self.client.get(URL).json()["window"]["is_open"])
        self.assert_refused(self.post(), "window_closed", 403)


class NoDatesTests(ClosedWindow, RegistrationBase):
    opens_in = None
    closes_in = None

    def test_closed_until_staff_set_dates(self):
        self.assert_closed()


class NotYetOpenTests(ClosedWindow, RegistrationBase):
    opens_in = timedelta(days=1)
    closes_in = timedelta(days=2)

    def test_closed_before_the_opening(self):
        self.assert_closed()


class AlreadyClosedTests(ClosedWindow, RegistrationBase):
    opens_in = -timedelta(days=2)
    closes_in = -timedelta(days=1)

    def test_closed_after_the_closing(self):
        self.assert_closed()


class MissingThresholdTests(ClosedWindow, RegistrationBase):
    min_credits = None

    def test_closed_while_a_threshold_is_unset(self):
        # R3: the window cannot be opened until both thresholds are set.
        self.assert_closed()


if __name__ == "__main__":
    unittest.main()
