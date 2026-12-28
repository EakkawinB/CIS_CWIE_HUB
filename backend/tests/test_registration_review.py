"""R3 step 6: department staff review registrations and set the registration window."""

import json
import unittest
from datetime import date
from decimal import Decimal
from unittest.mock import AsyncMock, patch

from app.models.academic_year import AcademicYear
from app.models.audit_log import AuditLog
from app.models.cwie_setting import CwieSetting
from app.models.student import Student
from app.models.student_registration import StudentRegistration
from app.models.user import User
from app.models.user_role import UserRole
from app.routers import registration_review as router_module
from app.services import registration_review_service as service
from tests.session_helpers import *  # noqa: F401,F403
from tests.session_helpers import Base2b

YEAR = UUID("e0000000-0000-4000-8000-000000000001")
OLD_YEAR = UUID("e0000000-0000-4000-8000-000000000002")
STAFF_ID = UUID("c0000000-0000-4000-8000-0000000000f1")
WAITING = UUID("f0000000-0000-4000-8000-000000000001")
OLD = UUID("f0000000-0000-4000-8000-000000000002")
BASE = "/staffs/student-registrations"


class ReviewBase(Base2b):
    real_account_check = True
    min_gpax = 2.25

    def setUp(self):
        super().setUp()
        self.app.include_router(router_module.router)
        self.app.include_router(router_module.window_router)
        now = datetime.now(timezone.utc)
        db = self.Session()
        db.add(AcademicYear(year_id=YEAR, year_be=2569, year_ce=2026, semester=1, is_current=True,
                            created_at=now, updated_at=now))
        db.add(AcademicYear(year_id=OLD_YEAR, year_be=2568, year_ce=2025, semester=1, is_current=False,
                            created_at=now, updated_at=now))
        db.add(CwieSetting(cwie_setting_id=uuid4(), academic_year_id=YEAR, min_gpax=self.min_gpax,
                           min_earned_credits=78, max_earned_credits=110))
        db.add(User(user_id=STAFF_ID, email="staff@email.kmutnb.ac.th", role="staff",
                    is_active=True, status="active"))
        for uid, role in ((USER_ID, "student"), (OTHER_ID, "student"), (STAFF_ID, "staff"), (ADMIN_ID, "admin")):
            db.add(UserRole(user_id=uid, role=role))
        db.add(Student(id=1, student_id="6704062600001", user_id=USER_ID, email="s1@email.kmutnb.ac.th",
                       first_name="ภูมิ", last_name="ใจดี", is_active=True, academic_year_id=YEAR,
                       eligibility_status="pending"))
        db.add(Student(id=2, student_id="6604062600002", user_id=OTHER_ID, email="s2@email.kmutnb.ac.th",
                       first_name="A", last_name="B", is_active=True, academic_year_id=OLD_YEAR,
                       eligibility_status="pending"))
        for rid, row, year, email, code, first, last in (
            (WAITING, 1, YEAR, "s1@email.kmutnb.ac.th", "6704062600001", "ภูมิ", "ใจดี"),
            (OLD, 2, OLD_YEAR, "s2@email.kmutnb.ac.th", "6604062600002", "A", "B"),
        ):
            db.add(StudentRegistration(
                registration_id=rid, student_row_id=row, academic_year_id=year, gpax=Decimal("3.42"),
                email=email, student_code=code, first_name=first, last_name=last,
                earned_credits=96, transcript_path=f"registrations/{year}/{row}/a.pdf", auto_check_passed=True,
                auto_check_notes=json.dumps([{"rule": "min_gpax", "passed": True, "value": 3.42, "limit": 2.25}]),
            ))
        db.commit()
        db.close()

        self.mail = AsyncMock()
        self.mail.send_registration_decision.return_value = True
        p = patch.object(service, "get_email_service", return_value=self.mail)
        p.start()
        self.addCleanup(p.stop)
        self.signed = []
        p = patch.object(service, "create_signed_download_url",
                         side_effect=lambda path, expires_in_seconds: self.signed.append((path, expires_in_seconds))
                         or "https://storage.example/signed")
        p.start()
        self.addCleanup(p.stop)

    def headers(self, user_id=STAFF_ID, email="staff@email.kmutnb.ac.th", role="staff"):
        issued = self.issue(user_id=user_id, email=email, role=role)
        return {"Authorization": f"Bearer {issued.token}"}

    def row(self, model, **where):
        db = self.Session()
        try:
            return db.query(model).filter_by(**where).one()
        finally:
            db.close()

    def approve(self, rid=WAITING, **body):
        return self.client.post(f"{BASE}/{rid}/approve", json=body or None, headers=self.headers())

    def request(self, *, roster_row=None, **typed):
        """Another waiting request, as typed into the public form."""
        rid = uuid4()
        values = {"email": "new@email.kmutnb.ac.th", "student_code": "6704062699999",
                  "first_name": "ใหม่", "last_name": "มาก", **typed}
        db = self.Session()
        db.add(StudentRegistration(
            registration_id=rid, student_row_id=roster_row, academic_year_id=YEAR, gpax=Decimal("3.10"),
            earned_credits=90, transcript_path="p", auto_check_passed=True, **values,
        ))
        db.commit()
        db.close()
        return rid

    def item(self, rid):
        body = self.client.get(BASE, headers=self.headers()).json()
        return next(item for item in body["items"] if item["registration_id"] == str(rid))

    def count_where(self, model, **where):
        db = self.Session()
        try:
            return db.query(model).filter_by(**where).count()
        finally:
            db.close()

    def count(self, model):
        db = self.Session()
        try:
            return db.query(model).count()
        finally:
            db.close()

    def reject(self, reason, rid=WAITING):
        return self.client.post(f"{BASE}/{rid}/reject", json={"reason": reason}, headers=self.headers())


class AccessTests(ReviewBase):
    def test_only_department_staff_reach_any_route(self):
        calls = [
            ("get", BASE, None), ("get", f"{BASE}/{WAITING}/transcript", None),
            ("post", f"{BASE}/{WAITING}/approve", None), ("post", f"{BASE}/{WAITING}/reject", {"reason": "x"}),
            ("get", "/staffs/registration-window", None),
            ("put", "/staffs/registration-window", {"opens_on": "2026-09-01", "closes_on": "2026-09-15"}),
        ]
        others = [(USER_ID, "s1@email.kmutnb.ac.th", "student"), (ADMIN_ID, "admin@email.kmutnb.ac.th", "admin")]
        for user_id, email, role in others:
            headers = self.headers(user_id, email, role)
            for method, url, body in calls:
                with self.subTest(role=role, url=url):
                    kwargs = {"headers": headers} if body is None else {"headers": headers, "json": body}
                    self.assertEqual(getattr(self.client, method)(url, **kwargs).status_code, 403)
        self.assertEqual(self.client.get(BASE).status_code, 401)


class QueueTests(ReviewBase):
    def test_the_queue_lists_waiting_requests_of_the_current_round_without_file_paths(self):
        body = self.client.get(BASE, headers=self.headers()).json()
        self.assertEqual(body["total"], 1)
        item = body["items"][0]
        self.assertEqual(
            (item["registration_id"], item["student_code"], item["first_name"], item["gpax"], item["earned_credits"],
             item["auto_check_passed"]),
            (str(WAITING), "6704062600001", "ภูมิ", 3.42, 96, True),
        )
        self.assertNotIn("registrations/", self.client.get(BASE, headers=self.headers()).text)

    def test_a_request_that_matches_the_roster_has_no_warning(self):
        item = self.item(WAITING)
        self.assertEqual((item["warnings"], item["blocked"]), ([], None))
        self.assertEqual(item["email"], "s1@email.kmutnb.ac.th")
        self.assertEqual(item["roster"],
                         {"first_name": "ภูมิ", "last_name": "ใจดี", "email": "s1@email.kmutnb.ac.th"})

    def test_differences_from_the_roster_are_flagged(self):
        rid = self.request(student_code="6704062600001", first_name="คนอื่น", last_name="ใจดี",
                           email="s6799999999999@email.kmutnb.ac.th")
        self.assertEqual(self.item(rid)["warnings"],
                         ["name_differs", "email_differs", "email_not_id", "duplicate"])
        # The first request shares the student ID, so it is a duplicate too.
        self.assertEqual(self.item(WAITING)["warnings"], ["duplicate"])

    def test_a_student_id_on_no_roster_is_labelled(self):
        rid = self.request()
        item = self.item(rid)
        self.assertEqual((item["warnings"], item["roster"], item["blocked"]), (["not_on_roster"], None, None))

    def test_requests_that_cannot_be_approved_say_why(self):
        taken = self.request(email="staff@email.kmutnb.ac.th")
        self.assertEqual(self.item(taken)["blocked"], "email_in_use")
        db = self.Session()
        db.query(Student).filter_by(id=1).update({"eligibility_status": "approved"})
        db.commit()
        db.close()
        self.assertEqual(self.item(WAITING)["blocked"], "already_approved")

    def test_the_transcript_opens_through_a_short_lived_link(self):
        response = self.client.get(f"{BASE}/{WAITING}/transcript", headers=self.headers())
        self.assertEqual(response.json(), {"url": "https://storage.example/signed"})
        self.assertEqual(self.signed, [(f"registrations/{YEAR}/1/a.pdf", 60)])
        self.assertEqual(self.client.get(f"{BASE}/{uuid4()}/transcript", headers=self.headers()).status_code, 404)


class DecisionTests(ReviewBase):
    def test_approval_updates_the_request_and_the_student_together(self):
        response = self.approve()
        self.assertEqual(response.json(), {"status": "approved", "email_sent": True})
        request = self.row(StudentRegistration, registration_id=WAITING)
        student = self.row(Student, id=1)
        self.assertEqual((request.status, request.reviewed_by), ("approved", STAFF_ID))
        self.assertIsNotNone(request.reviewed_at)
        self.assertEqual((student.eligibility_status, student.gpax), ("approved", 3.42))
        self.mail.send_registration_decision.assert_awaited_once_with(
            "s1@email.kmutnb.ac.th", "ภูมิ ใจดี", approved=True, reason=None)
        audit = self.row(AuditLog, action_code="eligibility.approve")
        self.assertEqual((audit.actor_user_id, audit.target_id), (STAFF_ID, str(WAITING)))

    def test_rejection_keeps_the_reason_and_leaves_gpax_alone(self):
        response = self.reject("  transcript ไม่ชัด  ")
        self.assertEqual(response.json(), {"status": "rejected", "email_sent": True})
        self.assertEqual(self.row(StudentRegistration, registration_id=WAITING).review_note, "transcript ไม่ชัด")
        student = self.row(Student, id=1)
        self.assertEqual((student.eligibility_status, student.gpax), ("pending", None))
        self.mail.send_registration_decision.assert_awaited_once_with(
            "s1@email.kmutnb.ac.th", "ภูมิ ใจดี", approved=False, reason="transcript ไม่ชัด")

    def test_a_rejection_of_a_rostered_id_goes_to_the_address_on_file(self):
        rid = self.request(student_code="6704062600001", first_name="ภูมิ", last_name="ใจดี",
                           email="thief@email.kmutnb.ac.th")
        self.assertEqual(self.reject("ข้อมูลไม่ตรง", rid).status_code, 200)
        self.mail.send_registration_decision.assert_awaited_once_with(
            "s1@email.kmutnb.ac.th", "ภูมิ ใจดี", approved=False, reason="ข้อมูลไม่ตรง")

    def test_a_rejection_of_an_id_on_no_roster_goes_to_the_typed_address(self):
        rid = self.request()
        self.assertEqual(self.reject("ข้อมูลไม่ตรง", rid).status_code, 200)
        self.mail.send_registration_decision.assert_awaited_once_with(
            "new@email.kmutnb.ac.th", "ใหม่ มาก", approved=False, reason="ข้อมูลไม่ตรง")

    def test_a_reason_is_required_and_capped(self):
        for reason in ("", "   ", "x" * 501):
            with self.subTest(reason=len(reason)):
                self.assertEqual(self.reject(reason).status_code, 422)
        self.assertEqual(self.row(StudentRegistration, registration_id=WAITING).status, "submitted")

    def test_a_decided_request_cannot_be_decided_again(self):
        self.approve()
        for response in (self.approve(), self.reject("late")):
            self.assertEqual((response.status_code, response.json()["detail"]["code"]), (409, "already_decided"))
        self.assertEqual(self.row(Student, id=1).eligibility_status, "approved")
        self.assertEqual(self.mail.send_registration_decision.await_count, 1)

    def test_a_request_of_another_round_is_not_reachable(self):
        self.assertEqual(self.approve(OLD).status_code, 404)
        self.assertEqual(self.row(Student, id=2).eligibility_status, "pending")

    def test_a_failed_email_keeps_the_decision_and_says_so(self):
        for failure in (False, RuntimeError("provider down")):
            with self.subTest(failure=failure):
                db = self.Session()
                db.query(StudentRegistration).filter_by(registration_id=WAITING).update({"status": "submitted"})
                db.query(Student).filter_by(id=1).update({"eligibility_status": "not_registered"})
                db.commit()
                db.close()
                send = self.mail.send_registration_decision
                send.side_effect = failure if isinstance(failure, Exception) else None
                send.return_value = False
                response = self.approve()
                self.assertEqual(response.json(), {"status": "approved", "email_sent": False})
                self.assertEqual(self.row(StudentRegistration, registration_id=WAITING).status, "approved")


class ApprovalWritesTests(ReviewBase):
    def test_a_flagged_request_needs_a_second_confirmation(self):
        rid = self.request(roster_row=1, student_code="6704062600001", first_name="ภูมิใจ", last_name="ใจดี",
                           email="phum@email.kmutnb.ac.th")
        response = self.approve(rid)
        self.assertEqual((response.status_code, response.json()["detail"]["code"]), (409, "needs_confirm"))
        self.assertEqual(self.row(Student, id=1).first_name, "ภูมิ")
        self.mail.send_registration_decision.assert_not_awaited()

        response = self.approve(rid, confirm=True)
        self.assertEqual(response.status_code, 200, response.text)
        student = self.row(Student, id=1)
        self.assertEqual((student.first_name, student.email, student.eligibility_status, student.gpax),
                         ("ภูมิใจ", "s1@email.kmutnb.ac.th", "approved", 3.1))
        # The typed address is not proof of who sent the form: the account keeps its own.
        self.assertEqual(self.row(User, user_id=USER_ID).email, "s1@email.kmutnb.ac.th")
        self.mail.send_registration_decision.assert_awaited_once_with(
            "s1@email.kmutnb.ac.th", "ภูมิใจ ใจดี", approved=True, reason=None)

    def test_approving_an_unknown_student_creates_the_account(self):
        rid = self.request()
        self.assertEqual(self.approve(rid).status_code, 200)
        user = self.row(User, email="new@email.kmutnb.ac.th")
        self.assertEqual((user.role, user.is_active, user.status), ("student", True, "active"))
        self.assertEqual(self.row(UserRole, user_id=user.user_id).role, "student")
        student = self.row(Student, student_id="6704062699999")
        self.assertEqual(
            (student.user_id, student.email, student.first_name, student.last_name, student.academic_year_id,
             student.eligibility_status, student.gpax),
            (user.user_id, "new@email.kmutnb.ac.th", "ใหม่", "มาก", YEAR, "approved", 3.1),
        )
        self.assertEqual(self.row(StudentRegistration, registration_id=rid).student_row_id, student.id)

    def test_a_roster_row_without_an_account_gets_one(self):
        db = self.Session()
        db.query(Student).filter_by(id=1).update({"user_id": None})
        db.commit()
        db.close()
        self.assertEqual(self.approve().status_code, 200)
        student = self.row(Student, id=1)
        self.assertEqual(self.row(User, user_id=student.user_id).email, "s1@email.kmutnb.ac.th")

    def test_a_roster_row_without_an_account_gets_the_roster_address_not_the_typed_one(self):
        db = self.Session()
        db.query(Student).filter_by(id=1).update({"user_id": None, "email": "roster1@email.kmutnb.ac.th"})
        db.commit()
        db.close()
        rid = self.request(student_code="6704062600001", first_name="ภูมิ", last_name="ใจดี",
                           email="thief@email.kmutnb.ac.th")
        self.assertEqual(self.approve(rid, confirm=True).status_code, 200)
        student = self.row(Student, id=1)
        self.assertEqual((student.email, self.row(User, user_id=student.user_id).email),
                         ("roster1@email.kmutnb.ac.th", "roster1@email.kmutnb.ac.th"))
        self.assertEqual(self.count_where(User, email="thief@email.kmutnb.ac.th"), 0)
        self.mail.send_registration_decision.assert_awaited_once_with(
            "roster1@email.kmutnb.ac.th", "ภูมิ ใจดี", approved=True, reason=None)

    def test_rejecting_writes_no_student_data(self):
        rid = self.request()
        before = self.count(Student), self.count(User)
        self.assertEqual(self.reject("ข้อมูลไม่ตรง", rid).status_code, 200)
        self.assertEqual((self.count(Student), self.count(User)), before)
        self.assertEqual(self.reject("x").status_code, 200)
        self.assertEqual(self.row(Student, id=1).eligibility_status, "pending")

    def test_an_address_of_another_account_is_never_taken_over(self):
        response = self.approve(self.request(email="staff@email.kmutnb.ac.th"), confirm=True)
        self.assertEqual((response.status_code, response.json()["detail"]["code"]), (409, "email_in_use"))
        self.assertEqual(self.row(User, user_id=STAFF_ID).role, "staff")

    def test_another_persons_address_on_a_rostered_request_is_ignored(self):
        rid = self.request(student_code="6704062600001", first_name="ภูมิ", last_name="ใจดี",
                           email="s2@email.kmutnb.ac.th")
        self.assertEqual(self.approve(rid, confirm=True).status_code, 200)
        self.assertEqual(self.row(Student, id=1).email, "s1@email.kmutnb.ac.th")
        self.assertEqual(self.row(User, user_id=USER_ID).email, "s1@email.kmutnb.ac.th")
        self.assertEqual(self.row(User, user_id=OTHER_ID).email, "s2@email.kmutnb.ac.th")

    def test_an_approved_student_cannot_be_overwritten(self):
        self.assertEqual(self.approve().status_code, 200)
        rid = self.request(student_code="6704062600001", email="thief@email.kmutnb.ac.th")
        response = self.approve(rid, confirm=True)
        self.assertEqual((response.status_code, response.json()["detail"]["code"]), (409, "already_approved"))
        self.assertEqual(self.row(Student, id=1).email, "s1@email.kmutnb.ac.th")


class WindowTests(ReviewBase):
    url = "/staffs/registration-window"

    def put(self, opens, closes):
        return self.client.put(self.url, json={"opens_on": opens, "closes_on": closes}, headers=self.headers())

    def test_the_window_is_stored_as_whole_bangkok_days(self):
        response = self.put("2026-09-01", "2026-09-15")
        self.assertEqual(response.status_code, 200, response.text)
        setting = self.row(CwieSetting, academic_year_id=YEAR)
        utc = lambda value: value if value.tzinfo else value.replace(tzinfo=timezone.utc)
        # 1 Sep 00:00 +07 up to, not including, 16 Sep 00:00 +07: the closing day counts.
        self.assertEqual(utc(setting.registration_opens_at), datetime(2026, 8, 31, 17, tzinfo=timezone.utc))
        self.assertEqual(utc(setting.registration_closes_at), datetime(2026, 9, 15, 17, tzinfo=timezone.utc))
        self.assertEqual(setting.updated_by, STAFF_ID)
        body = self.client.get(self.url, headers=self.headers()).json()
        self.assertEqual((body["opens_on"], body["closes_on"], body["year_be"], body["thresholds_set"]),
                         ("2026-09-01", "2026-09-15", 2569, True))
        audit = self.row(AuditLog, action_code="cwie_settings.registration_window")
        self.assertEqual(audit.details["old"], {"opens_on": None, "closes_on": None})
        self.assertEqual(audit.details["new"], {"opens_on": "2026-09-01", "closes_on": "2026-09-15"})

    def test_one_day_is_a_window_but_closing_before_opening_is_not(self):
        self.assertEqual(self.put("2026-09-01", "2026-09-01").status_code, 200)
        self.assertEqual(self.put("2026-09-02", "2026-09-01").status_code, 422)

    def test_both_dates_empty_closes_registration_and_one_alone_is_refused(self):
        self.put("2026-09-01", "2026-09-15")
        self.assertEqual(self.put("2026-09-01", None).status_code, 422)
        self.assertEqual(self.put(None, None).status_code, 200)
        self.assertIsNone(self.row(CwieSetting, academic_year_id=YEAR).registration_opens_at)


class WindowWithoutThresholdTests(ReviewBase):
    min_gpax = None

    def test_it_cannot_open_until_both_thresholds_are_set(self):
        response = self.client.put("/staffs/registration-window",
                                   json={"opens_on": "2026-09-01", "closes_on": "2026-09-15"}, headers=self.headers())
        self.assertEqual((response.status_code, response.json()["detail"]["code"]), (409, "thresholds_not_set"))
        body = self.client.get("/staffs/registration-window", headers=self.headers()).json()
        self.assertFalse(body["thresholds_set"])


if __name__ == "__main__":
    unittest.main()


class DecisionEmailTests(unittest.TestCase):
    def test_the_typed_name_and_reason_are_never_markup(self):
        from app.services.email_service import EmailService

        sent = {}

        async def capture(self, recipient, subject, html_body, text_body, otp=None):
            sent.update(subject=subject, html=html_body, text=text_body)
            return True

        with patch.object(EmailService, "_deliver", capture):
            run(EmailService().send_registration_decision(
                "s@email.kmutnb.ac.th", "<b>ภูมิ</b>", approved=False, reason="<a href=x>กด</a>"))
        self.assertNotIn("<b>", sent["html"])
        self.assertNotIn("<a ", sent["html"])
        self.assertIn("เหตุผล: <a href=x>กด</a>", sent["text"])
