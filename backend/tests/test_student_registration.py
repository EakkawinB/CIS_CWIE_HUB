"""The R3 registration form: GET and POST /me/registration.

Offline: in-memory SQLite, a fake Redis and a fake Storage.
"""

import unittest
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException

from app.config import settings

from app.models.academic_year import AcademicYear
from app.models.cwie_setting import CwieSetting
from app.models.student import Student
from app.models.student_registration import StudentRegistration
from app.models.system_setting import SystemSetting
from app.models.user_role import UserRole
from app.routers import student_registration as router_module
from app.services import student_registration_service as service
from tests.session_helpers import *  # noqa: F401,F403
from tests.session_helpers import Base2b

YEAR = UUID("e0000000-0000-4000-8000-000000000001")
OLD_YEAR = UUID("e0000000-0000-4000-8000-000000000002")
PDF = b"%PDF-1.7\n" + b"x" * 200


class RegistrationBase(Base2b):
    real_account_check = True
    status = "not_registered"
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
        db.add(AcademicYear(year_id=OLD_YEAR, year_be=2568, year_ce=2025, semester=1, is_current=False,
                            created_at=now, updated_at=now))
        db.add(CwieSetting(
            cwie_setting_id=uuid4(), academic_year_id=YEAR, min_gpax=self.min_gpax,
            min_earned_credits=self.min_credits, max_earned_credits=110,
            registration_opens_at=None if self.opens_in is None else now + self.opens_in,
            registration_closes_at=None if self.closes_in is None else now + self.closes_in,
        ))
        db.add(Student(student_id="6704062600001", user_id=USER_ID, email="s1@email.kmutnb.ac.th",
                       first_name="ภูมิ", last_name="ใจดี", first_name_en="Phum", last_name_en="Jaidee",
                       is_active=True, academic_year_id=YEAR, eligibility_status=self.status))
        # This account is only on last year's roster.
        db.add(Student(student_id="6604062600002", user_id=OTHER_ID, email="s2@email.kmutnb.ac.th",
                       first_name="A", last_name="B", is_active=True, academic_year_id=OLD_YEAR))
        for uid, role in ((USER_ID, "student"), (OTHER_ID, "student"), (ADMIN_ID, "admin")):
            db.add(UserRole(user_id=uid, role=role))
        db.commit()
        db.close()

        self.uploads = []
        self.deleted = []
        for name, fake in (("upload_file", self.fake_upload), ("delete_file", self.deleted.append)):
            patcher = patch.object(service, name, side_effect=fake)
            patcher.start()
            self.addCleanup(patcher.stop)

    def fake_upload(self, path, content, content_type, upsert=True):
        self.uploads.append({"path": path, "size": len(content), "type": content_type, "upsert": upsert})
        return path

    def auth(self, user_id=USER_ID, email="s1@email.kmutnb.ac.th", role="student"):
        issued = self.issue(user_id=user_id, email=email, role=role)
        return {"Authorization": f"Bearer {issued.token}"}

    def get(self, headers=None):
        return self.client.get("/me/registration", headers=headers or self.auth())

    def post(self, gpax="3.42", credits="96", content=PDF, name="transcript.pdf",
             mime="application/pdf", extra=None, headers=None):
        return self.client.post(
            "/me/registration",
            headers=headers or self.auth(),
            data={"gpax": gpax, "earned_credits": credits, **(extra or {})},
            files={"transcript": (name, content, mime)},
        )

    def rows(self):
        db = self.Session()
        try:
            return db.query(StudentRegistration).all()
        finally:
            db.close()

    def eligibility(self):
        db = self.Session()
        try:
            return db.query(Student).filter(Student.user_id == USER_ID).one().eligibility_status
        finally:
            db.close()

    def assert_nothing_saved(self):
        self.assertEqual(self.uploads, [])
        self.assertEqual(self.rows(), [])


class OpenWindowTests(RegistrationBase):
    def test_sending_the_form_signs_the_student_out(self):
        """R23 item 23: a waiting student is not signed in."""
        headers = self.auth()
        response = self.post(headers=headers)
        self.assertEqual(response.status_code, 201, response.text)
        cleared = " ".join(response.headers.get_list("set-cookie"))
        for name in (settings.SESSION_COOKIE_NAME, settings.CSRF_COOKIE_NAME):
            self.assertIn(f'{name}=""', cleared)
        self.assertEqual(self.get(headers=headers).status_code, 401)

    def test_a_saved_form_is_not_reported_as_an_error_when_sign_out_fails(self):
        failing = AsyncMock(side_effect=HTTPException(status_code=503))
        with patch.object(router_module.session_service, "revoke_session", new=failing):
            response = self.post()
        self.assertEqual(response.status_code, 201, response.text)
        self.assertIn(f'{settings.SESSION_COOKIE_NAME}=""', " ".join(response.headers.get_list("set-cookie")))
        self.assertEqual(len(self.rows()), 1)

    def test_the_form_reads_the_roster_and_the_rules(self):
        body = self.get().json()
        self.assertEqual(body["eligibility_status"], "not_registered")
        self.assertEqual(body["student_code"], "6704062600001")
        self.assertEqual((body["first_name"], body["last_name"]), ("ภูมิ", "ใจดี"))
        self.assertEqual((body["first_name_en"], body["last_name_en"]), ("Phum", "Jaidee"))
        self.assertTrue(body["window"]["is_open"])
        self.assertEqual(body["rules"], {"min_gpax": 2.25, "min_earned_credits": 78, "max_earned_credits": 110})
        self.assertEqual(body["max_upload_mb"], 10)
        self.assertIsNone(body["latest"])

    def test_a_submission_is_stored_and_waits_for_staff(self):
        response = self.post()
        self.assertEqual(response.status_code, 201, response.text)
        body = response.json()
        self.assertEqual(body["eligibility_status"], "pending")
        self.assertEqual(body["latest"]["status"], "submitted")
        self.assertTrue(body["latest"]["auto_check_passed"])
        self.assertEqual([c["rule"] for c in body["latest"]["checks"]], ["min_earned_credits", "min_gpax"])
        self.assertNotIn("transcript_path", response.text)

        [row] = self.rows()
        [upload] = self.uploads
        self.assertEqual(row.transcript_path, upload["path"])
        self.assertTrue(upload["path"].startswith(f"registrations/{YEAR}/"), upload["path"])
        self.assertTrue(upload["path"].endswith(".pdf"))
        self.assertNotIn("transcript.pdf", upload["path"])  # never built from the sent name
        self.assertEqual((upload["type"], upload["upsert"]), ("application/pdf", False))
        self.assertEqual(self.eligibility(), "pending")

    def test_a_failed_rule_still_reaches_staff_with_a_flag(self):
        response = self.post(gpax="2.00", credits="60")
        self.assertEqual(response.status_code, 201, response.text)
        latest = response.json()["latest"]
        self.assertFalse(latest["auto_check_passed"])
        self.assertEqual(
            latest["checks"],
            [{"rule": "min_earned_credits", "passed": False, "value": 60, "limit": 78},
             {"rule": "min_gpax", "passed": False, "value": 2.0, "limit": 2.25}],
        )

    def test_a_second_submission_while_waiting_is_refused(self):
        self.assertEqual(self.post().status_code, 201)
        again = self.post()
        self.assertEqual(again.status_code, 409)
        self.assertEqual(again.json()["detail"]["code"], "already_submitted")
        self.assertEqual(len(self.uploads), 1)

    def test_bad_numbers_are_input_errors(self):
        cases = [("4.01", "96", "gpax"), ("3.123", "96", "gpax"), ("abc", "96", "gpax"), ("-1", "96", "gpax"),
                 ("3.00", "-1", "earned_credits"), ("3.00", "96.5", "earned_credits"),
                 ("3.00", "111", "credits_over_max")]
        headers = self.auth()
        for gpax, credits, code in cases:
            with self.subTest(gpax=gpax, credits=credits):
                response = self.post(gpax=gpax, credits=credits, headers=headers)
                self.assertEqual(response.status_code, 422, response.text)
                self.assertEqual(response.json()["detail"]["code"], code)
        self.assert_nothing_saved()

    def test_only_a_real_pdf_is_accepted(self):
        cases = [
            {"name": "t.png", "mime": "image/png", "content": b"\x89PNG\r\n\x1a\n123"},
            {"name": "t.txt"},
            {"mime": "text/plain"},
            {"content": b"not a pdf"},
            {"content": b""},
        ]
        headers = self.auth()
        for case in cases:
            with self.subTest(**{k: str(v)[:20] for k, v in case.items()}):
                response = self.post(headers=headers, **case)
                self.assertEqual(response.status_code, 422, response.text)
                self.assertEqual(response.json()["detail"]["code"], "transcript_not_pdf")
        self.assert_nothing_saved()

    def test_the_size_limit_comes_from_the_system_settings(self):
        db = self.Session()
        db.add(SystemSetting(id=1, max_upload_size_mb=1))
        db.commit()
        db.close()
        response = self.post(content=b"%PDF-" + b"x" * (1024 * 1024))
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json()["detail"]["code"], "transcript_too_large")
        self.assert_nothing_saved()

    def test_a_file_of_exactly_the_limit_is_accepted(self):
        db = self.Session()
        db.add(SystemSetting(id=1, max_upload_size_mb=1))
        db.commit()
        db.close()
        head = b"%PDF-"
        over = self.post(content=head + b"x" * (1024 * 1024 - len(head) + 1))
        self.assertEqual(over.json()["detail"]["code"], "transcript_too_large")
        exact = self.post(content=head + b"x" * (1024 * 1024 - len(head)))
        self.assertEqual(exact.status_code, 201, exact.text)

    def test_name_and_student_id_cannot_be_sent(self):
        response = self.post(extra={"first_name": "Someone"})
        self.assertEqual(response.status_code, 422)
        self.assert_nothing_saved()

    def test_only_a_student_may_use_it(self):
        admin = self.auth(user_id=ADMIN_ID, email="admin@email.kmutnb.ac.th", role="admin")
        self.assertEqual(self.get(admin).status_code, 403)
        self.assertEqual(self.post(headers=admin).status_code, 403)
        self.assertEqual(self.client.get("/me/registration").status_code, 401)
        self.assert_nothing_saved()

    def test_a_student_not_on_this_years_roster_is_refused(self):
        old = self.auth(user_id=OTHER_ID, email="s2@email.kmutnb.ac.th")
        self.assertEqual(self.get(old).status_code, 404)
        self.assertEqual(self.post(headers=old).status_code, 404)
        self.assert_nothing_saved()

    def test_a_cookie_session_needs_the_csrf_header(self):
        issued = self.issue(user_id=USER_ID)
        response = self.post(headers=self.cookie(issued.token))
        self.assertEqual(response.status_code, 403)
        self.assert_nothing_saved()

    def test_nothing_is_recorded_when_storage_fails(self):
        with patch.object(service, "upload_file", side_effect=RuntimeError("down")):
            response = self.post()
        self.assertEqual(response.status_code, 503)
        self.assertEqual(self.rows(), [])
        self.assertEqual(self.eligibility(), "not_registered")

    def test_a_lost_race_removes_the_uploaded_file(self):
        db = self.Session()
        student = db.query(Student).filter(Student.user_id == USER_ID).one()
        db.add(StudentRegistration(student_row_id=student.id, academic_year_id=YEAR, gpax=3, earned_credits=90,
                                   transcript_path="p", auto_check_passed=True))
        db.commit()
        db.close()
        response = self.post()
        self.assertEqual(response.status_code, 409, response.text)
        self.assertEqual(self.deleted, [self.uploads[0]["path"]])


class RejectedMayResubmitTests(RegistrationBase):
    status = "rejected"

    def test_the_history_is_kept(self):
        db = self.Session()
        student = db.query(Student).filter(Student.user_id == USER_ID).one()
        db.add(StudentRegistration(student_row_id=student.id, academic_year_id=YEAR, gpax=3, earned_credits=90,
                                   transcript_path="p", auto_check_passed=True, status="rejected",
                                   review_note="ไฟล์ไม่ชัด",
                                   submitted_at=datetime.now(timezone.utc) - timedelta(days=1)))
        db.commit()
        db.close()
        self.assertEqual(self.get().json()["latest"]["review_note"], "ไฟล์ไม่ชัด")
        response = self.post()
        self.assertEqual(response.status_code, 201, response.text)
        self.assertEqual(response.json()["latest"]["status"], "submitted")
        self.assertEqual(len(self.rows()), 2)


class ApprovedTests(RegistrationBase):
    status = "approved"

    def test_an_approved_student_does_not_register_again(self):
        response = self.post()
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["detail"]["code"], "already_approved")
        self.assert_nothing_saved()


class ClosedWindow:
    def assert_closed(self):
        self.assertFalse(self.get().json()["window"]["is_open"])
        response = self.post()
        self.assertEqual(response.status_code, 403, response.text)
        self.assertEqual(response.json()["detail"]["code"], "window_closed")
        self.assert_nothing_saved()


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
