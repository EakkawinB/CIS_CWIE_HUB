"""Module 4b: the eight application statuses (R7, R32) through the API.

Offline: SQLite in memory, sign-in overridden, e-mail replaced by a recorder.
Locking is not covered here (SQLite has none): see the Postgres check in the plan.
"""

import unittest
from datetime import date, datetime, timedelta, timezone
from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool


@compiles(JSONB, "sqlite")
def _compile_jsonb_for_sqlite(type_, compiler, **kw):
    return "JSON"


from app import models  # noqa: E402,F401
from app.core.dependencies import get_current_user  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.models.academic_year import AcademicYear  # noqa: E402
from app.models.application import StudentApplication  # noqa: E402
from app.models.audit_log import AuditLog  # noqa: E402
from app.models.company import Company  # noqa: E402
from app.models.cwie_setting import CwieSetting  # noqa: E402
from app.models.internship import Internship  # noqa: E402
from app.models.position import Position  # noqa: E402
from app.models.staff import Staff  # noqa: E402
from app.models.student import Student  # noqa: E402
from app.models.user import User  # noqa: E402
from app.routers import application as application_router  # noqa: E402
from app.routers import position as position_router  # noqa: E402
from app.routers import staff_application as staff_application_router  # noqa: E402

test_app = FastAPI()
test_app.include_router(application_router.router)
test_app.include_router(position_router.router)
test_app.include_router(staff_application_router.router)

ME = "6504062630001"
OTHER = "6504062630002"
STAFF_USER = uuid4()
BANGKOK = timezone(timedelta(hours=7))


class Outbox:
    def __init__(self):
        self.sent = []
        self.ok = True

    async def send_notice(self, recipient, subject, lines):
        self.sent.append((recipient, subject, "\n".join(lines)))
        return self.ok


class ApplicationFlowTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)

        @event.listens_for(self.engine, "connect")
        def _register_uuid_function(dbapi_connection, _record):
            dbapi_connection.create_function("gen_random_uuid", 0, lambda: uuid4().hex)

        Base.metadata.create_all(self.engine)
        self.SessionLocal = sessionmaker(bind=self.engine, autoflush=False, autocommit=False)

        def override_get_db():
            db = self.SessionLocal()
            try:
                yield db
            finally:
                db.close()

        test_app.dependency_overrides[get_db] = override_get_db
        self.addCleanup(test_app.dependency_overrides.clear)
        self.addCleanup(self.engine.dispose)
        self.client = TestClient(test_app)

        self.outbox = Outbox()
        patcher = patch.object(staff_application_router, "get_email_service", lambda: self.outbox)
        patcher.start()
        self.addCleanup(patcher.stop)

        now = datetime.now(timezone.utc)
        self.year = uuid4()
        self.add(AcademicYear(year_id=self.year, year_be=2569, year_ce=2026, semester=1, is_current=True,
                              created_at=now, updated_at=now))
        self.add(User(user_id=STAFF_USER, email="staff@kmutnb.ac.th", role="staff"))
        self.add(Staff(staff_id=uuid4(), user_id=STAFF_USER, first_name="ฝ่าย", last_name="สหกิจ"))
        for row_id, code in ((1, ME), (2, OTHER), (3, "6504062630003")):
            self.add(Student(id=row_id, student_id=code, email=f"s{code}@email.kmutnb.ac.th",
                             academic_year_id=self.year, first_name="สมชาย", last_name="ใจดี",
                             eligibility_status="approved"))
        self.company_id = self.company("Acme")

    # -- helpers ---------------------------------------------------------

    def add(self, *rows):
        with self.SessionLocal() as db:
            db.add_all(rows)
            db.commit()

    def get(self, model, key):
        with self.SessionLocal() as db:
            return db.get(model, key)

    def edit(self, model, key, **fields):
        with self.SessionLocal() as db:
            row = db.get(model, key)
            for name, value in fields.items():
                setattr(row, name, value)
            db.commit()

    def company(self, name, **fields):
        company_id = uuid4()
        self.add(Company(company_id=company_id, company_name=name, **fields))
        return company_id

    def position(self, **fields):
        position_id = uuid4()
        fields.setdefault("capacity", 2)
        fields.setdefault("start_date", date(2027, 6, 1))
        fields.setdefault("end_date", date(2027, 10, 1))
        fields.setdefault("company_id", self.company_id)
        self.add(Position(position_id=position_id, position_name="Developer", status="open", **fields))
        return position_id

    def application(self, student_id, position_id, status="pending_review", **fields):
        application_id = uuid4()
        self.add(StudentApplication(application_id=application_id, student_id=student_id,
                                    position_id=position_id, status=status, **fields))
        return application_id

    def internship(self, student_id, position_id, status="placed"):
        application_id = self.application(student_id, position_id, "confirmed")
        self.add(Internship(internship_id=uuid4(), application_id=application_id, student_id=student_id,
                            position_id=position_id, status=status,
                            **({"closed_at": datetime.now(timezone.utc), "closed_by_staff_id": uuid4()} if status == "closed" else {})))
        return application_id

    def as_student(self, code=ME):
        test_app.dependency_overrides[get_current_user] = lambda: {"sub": code, "role": "student"}

    def as_staff(self):
        test_app.dependency_overrides[get_current_user] = lambda: {"sub": str(STAFF_USER), "role": "staff",
                                                                   "user_id": str(STAFF_USER)}

    def apply(self, position_id):
        self.as_student()
        return self.client.post("/applications", json={"position_id": str(position_id)})

    def staff(self, application_id, action, **body):
        self.as_staff()
        return self.client.post(f"/staffs/applications/{application_id}/{action}", json=body or None)

    def schedule(self, application_id, when="2027-01-17T10:00:00+07:00", where="ออนไลน์"):
        self.as_staff()
        return self.client.patch(f"/staffs/applications/{application_id}/interview",
                                 json={"interview_at": when, "interview_location": where})

    def status_of(self, application_id):
        return self.get(StudentApplication, application_id).status

    def code_of(self, response):
        detail = response.json()["detail"]
        return detail["code"] if isinstance(detail, dict) else detail

    def assertRefused(self, response, code, status=409):
        self.assertEqual(response.status_code, status, response.text)
        self.assertEqual(self.code_of(response), code, response.text)

    # -- applying --------------------------------------------------------

    def test_a_new_application_waits_for_review(self):
        response = self.apply(self.position())
        self.assertEqual(response.status_code, 201, response.text)
        self.assertEqual(response.json()["status"], "pending_review")

    def test_several_positions_may_be_open_but_not_the_same_one_twice(self):
        first, second = self.position(), self.position()
        self.assertEqual(self.apply(first).status_code, 201)
        self.assertEqual(self.apply(second).status_code, 201)
        self.assertRefused(self.apply(first), "already_open")

    def test_the_open_applications_limit_comes_from_the_settings(self):
        self.add(CwieSetting(academic_year_id=self.year, max_concurrent_applications=1))
        first = self.position()
        self.assertEqual(self.apply(first).status_code, 201)
        self.assertRefused(self.apply(self.position()), "limit_reached")

    def test_closed_applications_do_not_count_toward_the_limit(self):
        self.add(CwieSetting(academic_year_id=self.year, max_concurrent_applications=1))
        self.application(1, self.position(), "withdrawn")
        self.application(1, self.position(), "interview_rejected")
        self.assertEqual(self.apply(self.position()).status_code, 201)

    def test_no_second_try_at_a_position_after_a_refusal_or_a_decline(self):
        for status in ("interview_rejected", "placement_rejected", "declined"):
            with self.subTest(status=status):
                position = self.position()
                self.application(1, position, status)
                self.assertRefused(self.apply(position), "applied_before")

    def test_a_withdrawn_or_position_full_application_may_try_again(self):
        withdrawn, full = self.position(), self.position()
        self.application(1, withdrawn, "withdrawn")
        self.application(1, full, "placement_rejected", closed_reason="position_full")
        self.assertEqual(self.apply(withdrawn).status_code, 201)
        self.assertEqual(self.apply(full).status_code, 201)

    def test_no_application_after_the_closing_day(self):
        today = datetime.now(BANGKOK).date()
        self.assertEqual(self.apply(self.position(application_deadline=today)).status_code, 201)
        self.assertRefused(self.apply(self.position(application_deadline=today - timedelta(days=1))), "closed")

    def test_offers_leave_a_position_open_but_confirmed_places_close_it(self):
        offered = self.position(capacity=1)
        self.application(2, offered, "placement_offered")
        self.assertEqual(self.apply(offered).status_code, 201)
        taken = self.position(capacity=1)
        self.internship(2, taken)
        self.assertRefused(self.apply(taken), "position_full")

    def test_a_placed_student_cannot_apply(self):
        self.internship(1, self.position())
        self.assertRefused(self.apply(self.position()), "has_internship")

    def test_the_student_sees_every_open_application_and_no_staff_note(self):
        first = self.application(1, self.position(), "placement_rejected", rejection_reason="บันทึกภายใน")
        self.application(1, self.position())
        self.application(1, self.position(), "interview_passed")
        self.as_student()
        body = self.client.get("/matching/me").json()
        self.assertEqual(len(body["active_applications"]), 2)
        self.assertEqual(len(body["application_history"]), 3)
        row = next(r for r in body["application_history"] if r["application_id"] == str(first))
        self.assertNotIn("rejection_reason", row)
        self.assertNotIn("outcome_recorded_by", row)

    # -- interview -------------------------------------------------------

    def test_saving_an_appointment_mails_the_student_once(self):
        application = self.application(1, self.position())
        response = self.schedule(application)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["status"], "pending_review")
        self.assertTrue(response.json()["email_sent"])
        recipient, subject, text = self.outbox.sent[0]
        self.assertEqual(recipient, f"s{ME}@email.kmutnb.ac.th")
        self.assertIn("นัดสัมภาษณ์", subject)
        self.assertIn("17 ม.ค. 2570 10:00 น.", text)
        self.assertIn("ออนไลน์", text)

        unchanged = self.schedule(application)
        self.assertEqual(unchanged.status_code, 200)
        self.assertIsNone(unchanged.json()["email_sent"])
        self.assertEqual(len(self.outbox.sent), 1)

        self.schedule(application, when="2027-01-18T13:30:00+07:00")
        self.assertIn("เปลี่ยนนัด", self.outbox.sent[1][1])

    def test_an_appointment_needs_a_place_and_a_zone(self):
        application = self.application(1, self.position())
        self.assertEqual(self.schedule(application, where="  ").status_code, 422)
        self.assertEqual(self.schedule(application, when="2027-01-17T10:00:00").status_code, 422)

    def test_only_a_waiting_application_gets_an_appointment(self):
        application = self.application(1, self.position(), "interview_passed")
        self.assertRefused(self.schedule(application), "wrong_status")

    def test_a_result_needs_no_appointment(self):
        passed = self.application(1, self.position())
        failed = self.application(2, self.position())
        self.assertEqual(self.staff(passed, "interview-result", passed=True).status_code, 200)
        self.assertEqual(self.staff(failed, "interview-result", passed=False).status_code, 200)
        self.assertEqual(self.status_of(passed), "interview_passed")
        self.assertEqual(self.status_of(failed), "interview_rejected")
        self.assertEqual(len(self.outbox.sent), 2)
        self.assertIn("ไม่ผ่านสัมภาษณ์", self.outbox.sent[1][2])
        self.assertRefused(self.staff(passed, "interview-result", passed=False), "wrong_status")

    def test_a_failed_mail_keeps_the_result(self):
        self.outbox.ok = False
        application = self.application(1, self.position())
        response = self.staff(application, "interview-result", passed=True)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertFalse(response.json()["email_sent"])
        self.assertEqual(self.status_of(application), "interview_passed")

    # -- the company's choice --------------------------------------------

    def test_an_offer_copies_the_dates_and_mails_the_student(self):
        application = self.application(1, self.position(), "interview_passed")
        response = self.staff(application, "offer")
        self.assertEqual(response.status_code, 200, response.text)
        row = self.get(StudentApplication, application)
        self.assertEqual((row.status, row.start_date, row.end_date),
                         ("placement_offered", date(2027, 6, 1), date(2027, 10, 1)))
        self.assertIsNotNone(row.outcome_recorded_by)
        self.assertEqual(len(self.outbox.sent), 1)

    def test_offers_stop_at_the_number_of_places(self):
        position = self.position(capacity=2)
        self.internship(3, position)
        self.application(2, position, "placement_offered")
        application = self.application(1, position, "interview_passed")
        self.assertRefused(self.staff(application, "offer"), "position_full")
        self.assertEqual(self.status_of(application), "interview_passed")

    def test_a_declined_offer_frees_the_place(self):
        position = self.position(capacity=1)
        self.application(2, position, "declined")
        application = self.application(1, position, "interview_passed")
        self.assertEqual(self.staff(application, "offer").status_code, 200)

    def test_a_closed_placement_frees_its_place(self):
        position = self.position(capacity=1)
        self.internship(3, position, status="closed")
        application = self.application(1, position, "interview_passed")
        self.assertEqual(self.staff(application, "offer").status_code, 200)

    def test_an_offer_needs_places_and_dates(self):
        for fields, code in (({"capacity": None}, "no_capacity"),
                             ({"start_date": None}, "no_dates"),
                             ({"end_date": None}, "no_dates")):
            with self.subTest(**fields):
                application = self.application(1, self.position(**fields), "interview_passed")
                self.assertRefused(self.staff(application, "offer"), code)

    def test_a_blocked_or_removed_company_cannot_be_offered_but_a_paused_one_can(self):
        for fields in ({"status": "blocked"}, {"is_active": False}):
            with self.subTest(**fields):
                position = self.position(company_id=self.company("No", **fields))
                application = self.application(1, position, "interview_passed")
                self.assertRefused(self.staff(application, "offer"), "company_unavailable")
        position = self.position(company_id=self.company("Later", status="paused"))
        self.assertEqual(self.staff(self.application(1, position, "interview_passed"), "offer").status_code, 200)

    def test_a_placed_student_cannot_be_offered(self):
        self.internship(1, self.position())
        application = self.application(1, self.position(), "interview_passed")
        self.assertRefused(self.staff(application, "offer"), "has_internship")

    def test_not_chosen_after_the_interview_needs_no_reason(self):
        application = self.application(1, self.position(), "interview_passed")
        self.assertEqual(self.staff(application, "not-chosen").status_code, 200)
        self.assertEqual(self.status_of(application), "placement_rejected")
        self.assertEqual(len(self.outbox.sent), 1)

    def test_taking_back_an_offer_needs_a_reason(self):
        application = self.application(1, self.position(), "placement_offered")
        self.assertRefused(self.staff(application, "not-chosen"), "reason_required", 422)
        self.assertRefused(self.staff(application, "not-chosen", reason="  "), "reason_required", 422)
        self.assertEqual(self.staff(application, "not-chosen", reason="บริษัทถอนข้อเสนอ").status_code, 200)
        row = self.get(StudentApplication, application)
        self.assertEqual((row.status, row.rejection_reason), ("placement_rejected", "บริษัทถอนข้อเสนอ"))
        self.assertNotIn("บริษัทถอนข้อเสนอ", self.outbox.sent[0][2])

    # -- one step back ----------------------------------------------------

    def test_staff_undo_one_step_with_a_reason(self):
        for before, after in (("interview_passed", "pending_review"),
                              ("interview_rejected", "pending_review"),
                              ("placement_offered", "interview_passed"),
                              ("placement_rejected", "interview_passed")):
            with self.subTest(before=before):
                application = self.application(1, self.position(), before,
                                               start_date=date(2027, 6, 1), end_date=date(2027, 10, 1),
                                               rejection_reason="เดิม")
                response = self.staff(application, "step-back", reason="กดผิด")
                self.assertEqual(response.status_code, 200, response.text)
                row = self.get(StudentApplication, application)
                self.assertEqual((row.status, row.start_date, row.rejection_reason), (after, None, None))
        self.assertEqual(len(self.outbox.sent), 4)
        with self.SessionLocal() as db:
            logs = db.query(AuditLog).filter(AuditLog.action_code == "application.step_back").all()
        self.assertEqual({log.details["reason"] for log in logs}, {"กดผิด"})
        self.assertEqual(logs[0].details.keys(), {"from", "status", "reason", "email_sent"})

    def test_the_correction_mail_names_the_status_the_student_sees(self):
        unset = self.application(1, self.position(), "interview_passed")
        booked = self.application(1, self.position(), "interview_passed",
                                  interview_at=datetime(2027, 1, 17, 3, 0, tzinfo=timezone.utc))
        self.staff(unset, "step-back", reason="x")
        self.staff(booked, "step-back", reason="x")
        self.assertIn("รอนัดสัมภาษณ์", self.outbox.sent[0][2])
        self.assertIn("รอผลการสัมภาษณ์", self.outbox.sent[1][2])

    def test_a_step_back_needs_a_reason(self):
        application = self.application(1, self.position(), "interview_passed")
        self.assertEqual(self.staff(application, "step-back").status_code, 422)
        self.assertEqual(self.staff(application, "step-back", reason=" ").status_code, 422)

    def test_nothing_to_undo_on_the_students_own_or_a_system_result(self):
        for status, fields in (("pending_review", {}), ("declined", {}), ("withdrawn", {}),
                               ("placement_rejected", {"closed_reason": "position_full"})):
            with self.subTest(status=status):
                application = self.application(1, self.position(), status, **fields)
                self.assertRefused(self.staff(application, "step-back", reason="x"), "cannot_step_back")

    def test_nothing_to_undo_once_the_student_is_placed(self):
        application = self.application(1, self.position(), "interview_rejected")
        self.internship(1, self.position())
        self.assertRefused(self.staff(application, "step-back", reason="x"), "has_internship")

    # -- the student's own actions ----------------------------------------

    def act(self, application_id, action, code=ME):
        self.as_student(code)
        return self.client.post(f"/applications/{application_id}/{action}")

    def test_withdraw_only_while_waiting(self):
        waiting = self.application(1, self.position())
        self.assertEqual(self.act(waiting, "withdraw").status_code, 200)
        self.assertEqual(self.status_of(waiting), "withdrawn")
        for status in ("interview_passed", "placement_offered", "declined"):
            with self.subTest(status=status):
                self.assertRefused(self.act(self.application(1, self.position(), status), "withdraw"), "wrong_status")

    def test_decline_after_passing_or_being_offered(self):
        for status in ("interview_passed", "placement_offered"):
            with self.subTest(status=status):
                application = self.application(1, self.position(), status)
                self.assertEqual(self.act(application, "decline").status_code, 200)
                self.assertEqual(self.status_of(application), "declined")
        self.assertRefused(self.act(self.application(1, self.position()), "decline"), "wrong_status")

    def test_another_students_application_is_not_found(self):
        application = self.application(1, self.position())
        self.assertEqual(self.act(application, "withdraw", code=OTHER).status_code, 404)
        self.assertEqual(self.status_of(application), "pending_review")

    # -- staff lists and settings -----------------------------------------

    def test_staff_see_offers_and_placements_as_taken(self):
        position = self.position(capacity=3)
        self.internship(3, position)
        self.application(2, position, "placement_offered")
        self.application(1, position, "interview_passed")
        self.as_staff()
        row = next(r for r in self.client.get("/positions").json() if r["position_id"] == str(position))
        self.assertEqual(row["taken"], 2)

    def test_staff_set_and_clear_the_open_applications_limit(self):
        self.as_staff()
        self.assertEqual(self.client.get("/staffs/application-settings").json(),
                         {"max_concurrent_applications": None})
        for value in (3, None):
            response = self.client.put("/staffs/application-settings", json={"max_concurrent_applications": value})
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.json(), {"max_concurrent_applications": value})
        self.assertEqual(
            self.client.put("/staffs/application-settings", json={"max_concurrent_applications": 0}).status_code, 422)
        self.assertEqual(self.client.put("/staffs/application-settings", json={}).status_code, 422)

    def test_only_staff_reach_the_staff_actions(self):
        application = self.application(1, self.position(), "interview_passed")
        for role in ("student", "advisor", "mentor", "admin"):
            test_app.dependency_overrides[get_current_user] = lambda role=role: {"sub": str(uuid4()), "role": role}
            for action, body in (("interview-result", {"passed": True}), ("offer", None),
                                 ("not-chosen", None), ("step-back", {"reason": "x"})):
                with self.subTest(role=role, action=action):
                    response = self.client.post(f"/staffs/applications/{application}/{action}", json=body)
                    self.assertEqual(response.status_code, 403, response.text)
            self.assertEqual(self.client.get("/staffs/application-settings").status_code, 403)
        self.assertEqual(self.status_of(application), "interview_passed")


if __name__ == "__main__":
    unittest.main()
