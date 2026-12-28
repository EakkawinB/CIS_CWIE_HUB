"""Module 6: weekly diary and timesheet (R4, R10, R12, R39).

Offline: SQLite in memory, sign-in overridden, Storage replaced by a recorder.
"""

import unittest
from datetime import datetime, time, timedelta, timezone
from unittest.mock import ANY, patch
from uuid import uuid4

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
from app.core.round_phase import BANGKOK  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.models.academic_year import AcademicYear  # noqa: E402
from app.models.advisor import Advisor  # noqa: E402
from app.models.advisor_assignment import AdvisorStudentAssignment  # noqa: E402
from app.models.audit_log import AuditLog  # noqa: E402
from app.models.company import Company  # noqa: E402
from app.models.internship import Internship  # noqa: E402
from app.models.mentor import Mentor  # noqa: E402
from app.models.mentor_assignment import MentorAssignment  # noqa: E402
from app.models.position import Position  # noqa: E402
from app.models.staff import Staff  # noqa: E402
from app.models.student import Student  # noqa: E402
from app.models.timesheet import Timesheet  # noqa: E402
from app.models.user import User  # noqa: E402
from app.models.weekly_diary import WeeklyDiary  # noqa: E402
from app.models.weekly_period import WeeklyPeriod  # noqa: E402
from app.routers import weekly_diary as router  # noqa: E402
from app.services import timesheet_service  # noqa: E402

test_app = FastAPI()
test_app.include_router(router.router)

ME = "6504062630001"
OTHER = "6504062630002"
PDF = b"%PDF-1.4 hours"
STAFF, ADVISOR, ADVISOR2, MENTOR, MENTOR2 = (uuid4() for _ in range(5))


class WeeksTestCase(unittest.TestCase):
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

        self.stored, self.deleted = {}, []
        for name, fake in (
            ("upload_file", lambda path, content, content_type, upsert=True: self.stored.update({path: content_type})),
            ("delete_file", self.deleted.append),
            ("create_signed_download_url", lambda path, expires_in_seconds=60: f"https://signed.example/{path}"),
        ):
            patcher = patch.object(timesheet_service, name, fake)
            patcher.start()
            self.addCleanup(patcher.stop)

        now = datetime.now(timezone.utc)
        self.year = uuid4()
        self.add(AcademicYear(year_id=self.year, year_be=2569, year_ce=2026, semester=1, is_current=True,
                              created_at=now, updated_at=now))
        for user_id, role in ((STAFF, "staff"), (ADVISOR, "advisor"), (ADVISOR2, "advisor"),
                              (MENTOR, "mentor"), (MENTOR2, "mentor")):
            self.add(User(user_id=user_id, email=f"{user_id.hex}@kmutnb.ac.th", role=role))
        self.add(Staff(staff_id=uuid4(), user_id=STAFF, first_name="ฝ่าย", last_name="สหกิจ"))
        self.advisor_id, self.advisor2_id, self.mentor_id, self.mentor2_id = (uuid4() for _ in range(4))
        self.add(Advisor(advisor_id=self.advisor_id, user_id=ADVISOR, first_name="มาลี", last_name="ใจดี"),
                 Advisor(advisor_id=self.advisor2_id, user_id=ADVISOR2, first_name="สมชาย", last_name="ใจดี"))
        company = uuid4()
        self.add(Company(company_id=company, company_name="บริษัท ตัวอย่าง"))
        self.add(Mentor(mentor_id=self.mentor_id, user_id=MENTOR, academic_year_id=self.year, company_id=company,
                        first_name="ปลา", last_name="พี่เลี้ยง"),
                 Mentor(mentor_id=self.mentor2_id, user_id=MENTOR2, academic_year_id=self.year, company_id=company,
                        first_name="กุ้ง", last_name="พี่เลี้ยง"))
        position = uuid4()
        self.add(Position(position_id=position, company_id=company, position_name="Developer", capacity=2))

        self.today = datetime.now(BANGKOK).date()
        monday = self.today - timedelta(days=self.today.weekday())
        self.internship = uuid4()
        self.add(Student(id=1, student_id=ME, email=f"s{ME}@email.kmutnb.ac.th", academic_year_id=self.year,
                         first_name="ภูมิ", last_name="ทดสอบ", eligibility_status="approved"),
                 Student(id=2, student_id=OTHER, email=f"s{OTHER}@email.kmutnb.ac.th", academic_year_id=self.year,
                         first_name="ชูใจ", last_name="ทดสอบ", eligibility_status="approved"))
        self.add(Internship(internship_id=self.internship, application_id=uuid4(), student_id=1, position_id=position, status="placed",
                            start_date=monday - timedelta(days=14), end_date=monday + timedelta(days=13)))
        # Two weeks ago, this week, next week.
        self.past, self.current, self.future = uuid4(), uuid4(), uuid4()
        for number, (period_id, offset) in enumerate(((self.past, -14), (self.current, 0), (self.future, 7)), 1):
            first = monday + timedelta(days=offset)
            last = first + timedelta(days=6)
            self.add(WeeklyPeriod(period_id=period_id, internship_id=self.internship, week_no=number,
                                  start_date=first, end_date=last,
                                  student_deadline_at=datetime.combine(last, time(23, 59), BANGKOK)
                                  .astimezone(timezone.utc)))
        self.add(AdvisorStudentAssignment(assignment_id=uuid4(), student_id=1, advisor_id=self.advisor_id,
                                          assigned_by_staff_id=self.rows(Staff)[0].staff_id))
        self.add(MentorAssignment(assignment_id=uuid4(), internship_id=self.internship, mentor_id=self.mentor_id))

    # -- helpers ---------------------------------------------------------

    def add(self, *rows):
        with self.SessionLocal() as db:
            db.add_all(rows)
            db.commit()

    def rows(self, model):
        with self.SessionLocal() as db:
            return db.query(model).all()

    def change(self, model, **values):
        with self.SessionLocal() as db:
            db.query(model).update(values)
            db.commit()

    def sign_in(self, subject, role):
        test_app.dependency_overrides[get_current_user] = lambda: {
            "sub": str(subject), "role": role, "user_id": str(subject)}

    def as_student(self, code=ME):
        self.sign_in(code, "student")

    def assertRefused(self, response, code, status=409):
        self.assertEqual(response.status_code, status, response.text)
        self.assertEqual(response.json()["detail"]["code"], code, response.text)

    def weeks(self, code=ME):
        self.as_student(code)
        response = self.client.get("/students/me/weeks")
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def save_diary(self, period=None, work="ทำหน้า dashboard", problems=None):
        self.as_student()
        return self.client.put(f"/students/me/weeks/{period or self.past}/diary",
                               json={"work_content": work, "problems": problems})

    def send_diary(self, period=None, work="ทำหน้า dashboard", problems=None):
        self.as_student()
        return self.client.post(f"/students/me/weeks/{period or self.past}/diary/submit",
                                json={"work_content": work, "problems": problems})

    def attach(self, period=None, content=PDF, name="week.pdf", kind="application/pdf"):
        self.as_student()
        return self.client.put(f"/students/me/weeks/{period or self.past}/timesheet",
                               files={"file": (name, content, kind)})

    def send_hours(self, hours=40, period=None):
        self.as_student()
        return self.client.post(f"/students/me/weeks/{period or self.past}/timesheet/submit",
                                json={"reported_hours": hours})

    def sent_timesheet(self, hours=40, period=None):
        self.assertEqual(self.attach(period).status_code, 200)
        response = self.send_hours(hours, period)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def decide_hours(self, row, decision="approved", user=MENTOR, **extra):
        self.sign_in(user, "mentor")
        return self.client.patch(f"/mentors/me/timesheets/{row['timesheet_id']}",
                                 json={"decision": decision, "updated_at": row["updated_at"], **extra})

    def review(self, row, decision="acknowledged", user=ADVISOR, **extra):
        self.sign_in(user, "advisor")
        return self.client.patch(f"/advisors/me/diaries/{row['diary_id']}",
                                 json={"decision": decision, "updated_at": row["updated_at"], **extra})

    def reopen(self, kind, key, reason="ยืนยันผิด"):
        self.sign_in(STAFF, "staff")
        return self.client.post(f"/staffs/{kind}/{key}/reopen", json={"reason": reason})


class WeekListTests(WeeksTestCase):
    def test_lists_the_placement_weeks_with_the_future_locked(self):
        body = self.weeks()
        self.assertEqual([w["week_no"] for w in body["weeks"]], [1, 2, 3])
        self.assertEqual([w["open"] for w in body["weeks"]], [True, True, False])
        self.assertTrue(body["writable"])
        self.assertEqual((body["confirmed_hours"], body["min_total_hours"]), (0, None))

    def test_a_student_without_a_placement_has_no_weeks(self):
        body = self.weeks(OTHER)
        self.assertEqual((body["weeks"], body["writable"]), ([], False))

    def test_a_week_that_has_not_started_takes_nothing(self):
        self.assertRefused(self.save_diary(self.future), "week_not_open")
        self.assertRefused(self.send_diary(self.future), "week_not_open")
        self.assertRefused(self.attach(self.future), "week_not_open")
        self.assertEqual(self.stored, {})

    def test_another_students_week_is_not_found(self):
        self.as_student(OTHER)
        response = self.client.put(f"/students/me/weeks/{self.past}/diary", json={"work_content": "x"})
        self.assertEqual(response.status_code, 404)

    def test_a_closed_placement_is_read_only(self):
        self.change(Internship, status="closed", closed_at=datetime.now(timezone.utc),
                    closed_by_staff_id=self.rows(Staff)[0].staff_id)
        self.assertEqual(len(self.weeks()["weeks"]), 3)
        self.assertFalse(self.weeks()["writable"])
        self.assertRefused(self.save_diary(), "read_only")

    def test_a_cancelled_placement_shows_nothing(self):
        self.change(Internship, status="cancelled", cancel_reason="x", closed_at=datetime.now(timezone.utc),
                    closed_by_staff_id=self.rows(Staff)[0].staff_id)
        self.assertEqual(self.weeks()["weeks"], [])


class DiaryTests(WeeksTestCase):
    def test_a_draft_is_saved_and_updated_without_an_audit_row(self):
        self.assertEqual(self.save_diary(work="").status_code, 200)
        response = self.save_diary(work="ร่างที่สอง")
        self.assertEqual((response.json()["status"], response.json()["work_content"]), ("draft", "ร่างที่สอง"))
        self.assertEqual((len(self.rows(WeeklyDiary)), len(self.rows(AuditLog))), (1, 0))

    def test_sending_locks_it_so_a_late_autosave_changes_nothing(self):
        sent = self.send_diary(problems="ไม่มี").json()
        self.assertEqual(sent["status"], "submitted")
        self.assertRefused(self.save_diary(work="ร่างเก่าจากอีกแท็บ"), "locked")
        self.assertEqual(self.rows(WeeklyDiary)[0].work_content, "ทำหน้า dashboard")
        self.assertRefused(self.send_diary(), "locked")

    def test_an_empty_diary_cannot_be_sent(self):
        self.assertEqual(self.send_diary(work="   ").status_code, 422)

    def test_late_is_judged_against_the_weeks_deadline(self):
        self.assertTrue(self.send_diary(self.past).json()["late"])
        self.assertFalse(self.send_diary(self.current).json()["late"])

    def test_the_advisor_never_sees_a_draft(self):
        self.save_diary()
        self.sign_in(ADVISOR, "advisor")
        self.assertEqual(self.client.get("/advisors/me/diaries").json(), [])
        self.assertEqual(self.review(self.weeks()["weeks"][0]["diary"], user=ADVISOR).status_code, 404)

    def test_only_the_assigned_advisor_reviews(self):
        sent = self.send_diary().json()
        self.assertEqual(self.review(sent, user=ADVISOR2).status_code, 403)
        self.sign_in(ADVISOR2, "advisor")
        self.assertEqual(self.client.get("/advisors/me/diaries").json(), [])
        self.assertEqual(self.review(sent).json()["status"], "acknowledged")

    def test_returning_needs_a_comment_and_keeps_the_first_send_time(self):
        sent = self.send_diary(self.current).json()
        self.assertRefused(self.review(sent, "returned"), "reason_required", 422)
        returned = self.review(sent, "returned", note="ขอรายละเอียด").json()
        self.assertEqual(returned["status"], "returned")
        draft = self.save_diary(self.current, work="เพิ่มรายละเอียด").json()
        self.assertEqual((draft["status"], draft["review_note"]), ("draft", "ขอรายละเอียด"))
        again = self.send_diary(self.current, work="เพิ่มรายละเอียด").json()
        self.assertEqual((again["status"], again["submitted_at"], again["review_note"]),
                         ("submitted", sent["submitted_at"], None))

    def test_the_return_comment_survives_the_next_send_in_the_audit_log(self):
        self.review(self.send_diary().json(), "returned", note="ขอรายละเอียด")
        self.send_diary(work="ฉบับใหม่")
        reasons = [row.details.get("reason") for row in self.rows(AuditLog) if row.action_code == "diary.review"]
        self.assertEqual(reasons, ["ขอรายละเอียด"])

    def test_a_review_of_an_older_version_is_refused(self):
        sent = self.send_diary().json()
        self.review(sent, "returned", note="แก้")
        self.send_diary(work="ฉบับใหม่")
        self.assertRefused(self.review(sent), "changed")

    def test_an_advisor_sees_earlier_years_students(self):
        self.send_diary()
        self.change(AcademicYear, is_current=False)
        now = datetime.now(timezone.utc)
        self.add(AcademicYear(year_id=uuid4(), year_be=2570, year_ce=2027, semester=1, is_current=True,
                              created_at=now, updated_at=now))
        self.sign_in(ADVISOR, "advisor")
        self.assertEqual(len(self.client.get("/advisors/me/diaries").json()), 1)


class TimesheetTests(WeeksTestCase):
    def test_a_picked_file_is_a_draft_until_sent(self):
        draft = self.attach().json()
        self.assertEqual((draft["status"], draft["reported_hours"]), ("draft", None))
        self.sign_in(MENTOR, "mentor")
        self.assertEqual(self.client.get("/mentors/me/timesheets").json(), [])
        self.assertEqual(
            self.client.get(f"/mentors/me/timesheets/{draft['timesheet_id']}/file").status_code, 404)
        sent = self.send_hours(38).json()
        self.assertEqual((sent["status"], sent["reported_hours"]), ("submitted", 38))
        self.assertRefused(self.attach(), "locked")

    def test_hours_go_from_zero_to_a_week(self):
        self.attach()
        self.assertEqual(self.send_hours(169).status_code, 422)
        self.assertEqual(self.send_hours(-1).status_code, 422)
        self.assertEqual(self.send_hours(0).json()["reported_hours"], 0)

    def test_hours_without_a_file_are_refused(self):
        self.assertRefused(self.send_hours(), "no_file")

    def test_a_replaced_draft_file_leaves_nothing_behind(self):
        self.attach()
        first = next(iter(self.stored))
        self.attach(content=b"\x89PNG\r\n\x1a\n data", name="week.png", kind="image/png")
        self.assertEqual((len(self.stored), self.deleted), (2, [first]))

    def test_a_refused_file_is_not_stored(self):
        self.assertRefused(self.attach(content=b"not a pdf"), "file", 422)
        self.assertEqual((self.stored, self.rows(Timesheet)), ({}, []))

    def test_the_mentor_confirms_and_the_total_counts_only_that(self):
        first = self.sent_timesheet(40)
        self.sent_timesheet(30, self.current)
        self.assertEqual(self.decide_hours(first).json()["approved_hours"], 40)
        self.assertEqual(self.weeks()["confirmed_hours"], 40)

    def test_changing_the_hours_needs_a_reason(self):
        sent = self.sent_timesheet(40)
        self.assertRefused(self.decide_hours(sent, approved_hours=36), "reason_required", 422)
        confirmed = self.decide_hours(sent, approved_hours=36, note="ลาครึ่งวัน").json()
        self.assertEqual((confirmed["approved_hours"], confirmed["reported_hours"]), (36, 40))
        self.assertRefused(self.decide_hours(confirmed), "wrong_status")

    def test_asking_for_changes_needs_a_reason_and_a_new_file_starts_a_draft(self):
        sent = self.sent_timesheet()
        self.assertRefused(self.decide_hours(sent, "revision_requested"), "reason_required", 422)
        asked = self.decide_hours(sent, "revision_requested", note="ไฟล์ไม่มีลายเซ็น").json()
        self.assertRefused(self.send_hours(), "no_file")  # the same file is what was refused
        draft = self.attach().json()
        self.assertEqual((draft["status"], draft["review_note"]), ("draft", "ไฟล์ไม่มีลายเซ็น"))
        again = self.send_hours(36).json()
        self.assertEqual((again["status"], again["submitted_at"]), ("submitted", asked["submitted_at"]))
        self.assertRefused(self.decide_hours(sent), "changed")

    def test_only_the_active_mentor_of_the_placement_gets_in(self):
        sent = self.sent_timesheet()
        self.assertEqual(self.decide_hours(sent, user=MENTOR2).status_code, 403)
        self.change(MentorAssignment, status="ended", ended_at=datetime.now(timezone.utc),
                    ended_by_staff_id=self.rows(Staff)[0].staff_id, end_reason="ย้าย")
        self.assertEqual(self.decide_hours(sent).status_code, 403)
        self.assertEqual(
            self.client.get(f"/mentors/me/timesheets/{sent['timesheet_id']}/file").status_code, 403)

    def test_the_advisor_has_no_way_to_the_file(self):
        sent = self.sent_timesheet()
        self.sign_in(ADVISOR, "advisor")
        for who in ("mentors", "staffs"):
            path = f"/{who}{'/me' if who == 'mentors' else ''}/timesheets/{sent['timesheet_id']}/file"
            self.assertEqual(self.client.get(path).status_code, 403, path)

    def test_the_student_and_staff_open_the_file(self):
        sent = self.sent_timesheet()
        self.as_student()
        mine = self.client.get(f"/students/me/timesheets/{sent['timesheet_id']}/file")
        self.sign_in(STAFF, "staff")
        staff = self.client.get(f"/staffs/timesheets/{sent['timesheet_id']}/file")
        self.assertEqual((mine.status_code, staff.status_code), (200, 200))
        self.as_student(OTHER)
        self.assertEqual(
            self.client.get(f"/students/me/timesheets/{sent['timesheet_id']}/file").status_code, 404)


class StaffTests(WeeksTestCase):
    def test_reopening_sends_a_confirmed_timesheet_back_to_the_mentor(self):
        confirmed = self.decide_hours(self.sent_timesheet()).json()
        self.assertRefused(self.reopen("timesheets", confirmed["timesheet_id"], "  "), "reason_required", 422)
        reopened = self.reopen("timesheets", confirmed["timesheet_id"]).json()
        self.assertEqual((reopened["status"], reopened["approved_hours"]), ("submitted", None))
        self.assertEqual(self.weeks()["confirmed_hours"], 0)
        actions = [row.action_code for row in self.rows(AuditLog)]
        self.assertIn("timesheet.reopen", actions)

    def test_reopening_an_acknowledged_diary(self):
        done = self.review(self.send_diary().json()).json()
        reopened = self.reopen("diaries", done["diary_id"]).json()
        self.assertEqual(reopened["status"], "submitted")
        self.assertRefused(self.reopen("diaries", done["diary_id"]), "wrong_status")

    def test_only_staff_reopen(self):
        done = self.review(self.send_diary().json()).json()
        self.sign_in(ADVISOR, "advisor")
        response = self.client.post(f"/staffs/diaries/{done['diary_id']}/reopen", json={"reason": "x"})
        self.assertEqual(response.status_code, 403)

    def test_staff_see_what_was_sent_and_no_drafts(self):
        self.send_diary()
        self.sent_timesheet(period=self.current)
        self.save_diary(self.current)
        self.attach(self.past)
        self.sign_in(STAFF, "staff")
        data = self.client.get("/staffs/students/1/weeks").json()
        first, second = data["weeks"][0], data["weeks"][1]
        self.assertEqual((first["diary"]["status"], first["timesheet"]), ("submitted", None))
        self.assertEqual((second["diary"], second["timesheet"]["status"]), (None, "submitted"))
        self.assertEqual(self.client.get("/staffs/students/999/weeks").status_code, 404)

    def test_the_student_list_keeps_a_finished_placement(self):
        self.sign_in(STAFF, "staff")
        row = {"student_id": 1, "student_name": ANY, "student_code": ANY,
               "company_name": "บริษัท ตัวอย่าง"}
        self.assertIn(row, self.client.get("/staffs/weeks/students").json())
        with self.SessionLocal() as db:
            staff = db.query(Staff).one().staff_id
        self.change(Internship, status="closed", closed_at=datetime.now(timezone.utc), closed_by_staff_id=staff)
        self.assertIn(row, self.client.get("/staffs/weeks/students").json())
        self.change(Internship, status="cancelled", cancel_reason="x")
        self.assertEqual(self.client.get("/staffs/weeks/students").json(), [])

    def test_the_minimum_hours_setting(self):
        self.sign_in(STAFF, "staff")
        self.assertEqual(self.client.get("/staffs/hours-settings").json(), {"min_total_hours": None})
        self.assertEqual(self.client.put("/staffs/hours-settings", json={"min_total_hours": -1}).status_code, 422)
        self.assertEqual(self.client.put("/staffs/hours-settings", json={"min_total_hours": 450}).status_code, 200)
        self.assertEqual(self.weeks()["min_total_hours"], 450)


class RoleTests(WeeksTestCase):
    """Every module 6 route refuses every role it was not made for; admin is not staff (R6)."""

    ROUTES = {
        "student": [("get", "/students/me/weeks"), ("put", "/students/me/weeks/{id}/diary"),
                    ("post", "/students/me/weeks/{id}/diary/submit"), ("put", "/students/me/weeks/{id}/timesheet"),
                    ("post", "/students/me/weeks/{id}/timesheet/submit"), ("get", "/students/me/timesheets/{id}/file")],
        "advisor": [("get", "/advisors/me/diaries"), ("patch", "/advisors/me/diaries/{id}")],
        "mentor": [("get", "/mentors/me/timesheets"), ("patch", "/mentors/me/timesheets/{id}"),
                   ("get", "/mentors/me/timesheets/{id}/file")],
        "staff": [("get", "/staffs/timesheets/{id}/file"), ("post", "/staffs/timesheets/{id}/reopen"),
                  ("post", "/staffs/diaries/{id}/reopen"), ("get", "/staffs/hours-settings"),
                  ("put", "/staffs/hours-settings"), ("get", "/staffs/students/1/weeks"),
            ("get", "/staffs/weeks/students")],
    }

    def test_a_wrong_role_is_refused_everywhere(self):
        for role in ("student", "advisor", "mentor", "staff", "admin"):
            self.sign_in(uuid4(), role)
            for allowed, routes in self.ROUTES.items():
                if role == allowed:
                    continue
                for method, path in routes:
                    with self.subTest(role=role, method=method, path=path):
                        response = self.client.request(method.upper(), path.format(id=uuid4()))
                        self.assertEqual(response.status_code, 403, response.text)


if __name__ == "__main__":
    unittest.main()
