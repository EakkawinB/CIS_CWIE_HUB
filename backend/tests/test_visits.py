"""Module 7: co-op visits (R10, R12, R40).

Offline: SQLite in memory, sign-in overridden, Storage and e-mail replaced by recorders.
"""

import unittest
from datetime import datetime, time, timedelta, timezone
from unittest.mock import patch
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from tests.test_weeks import ADVISOR, ADVISOR2, ME, MENTOR, MENTOR2, OTHER, PDF, STAFF, WeeksTestCase

from app.core.dependencies import get_current_user
from app.core.round_phase import BANGKOK
from app.database import get_db
from app.models.advisor_assignment import AdvisorStudentAssignment
from app.models.audit_log import AuditLog
from app.models.coop_visit import CoopVisit, CoopVisitFile
from app.models.cwie_setting import CwieSetting
from app.models.internship import Internship
from app.models.mentor_assignment import MentorAssignment
from app.models.staff import Staff
from app.routers import coop_visit as router
from app.services import coop_visit_service

visit_app = FastAPI()
visit_app.include_router(router.router)

ADVISOR_MAIL = f"{ADVISOR.hex}@kmutnb.ac.th"
MENTOR_MAIL = f"{MENTOR.hex}@kmutnb.ac.th"
STUDENT_MAIL = f"s{ME}@email.kmutnb.ac.th"
REPORT = {"findings": "พบงานตรงสาย", "mentor_notes": "พี่เลี้ยงพอใจ", "student_progress": "ก้าวหน้าดี"}
# Nothing of these may reach a student or a mentor.
SECRET_KEYS = {"findings", "mentor_notes", "student_progress", "files", "outside_window_reason", "author_name"}


class VisitsTestCase(WeeksTestCase):
    def setUp(self):
        super().setUp()
        visit_app.dependency_overrides[get_db] = self._db
        self.addCleanup(visit_app.dependency_overrides.clear)
        self.client = TestClient(visit_app)
        self.mail, self.mail_works = [], True

        class Outbox:
            async def send_notice(_, recipient, subject, lines, link=None, note=None):
                self.mail.append((recipient, subject, "\n".join(lines)))
                return self.mail_works

        patcher = patch.object(router, "get_email_service", lambda: Outbox())
        patcher.start()
        self.addCleanup(patcher.stop)
        for name, fake in (
            ("upload_file", lambda path, content, content_type, upsert=True: self.stored.update({path: content_type})),
            ("delete_file", self.deleted.append),
            ("create_signed_download_url", lambda path, expires_in_seconds=60: f"https://signed.example/{path}"),
        ):
            patcher = patch.object(coop_visit_service, name, fake)
            patcher.start()
            self.addCleanup(patcher.stop)

    def _db(self):
        db = self.SessionLocal()
        try:
            yield db
        finally:
            db.close()

    def sign_in(self, subject, role):
        visit_app.dependency_overrides[get_current_user] = lambda: {
            "sub": str(subject), "role": role, "user_id": str(subject)}

    # -- helpers ---------------------------------------------------------

    def at(self, days, hour=10, minute=0):
        return datetime.combine(self.today + timedelta(days=days), time(hour, minute), BANGKOK).isoformat()

    def schedule(self, round_no=1, days=2, user=ADVISOR, location="ห้องประชุมบริษัท", reason=None, visit_at=None):
        self.sign_in(user, "advisor")
        return self.client.post(f"/advisors/me/internships/{self.internship}/visits", json={
            "round_no": round_no, "visit_at": visit_at or self.at(days), "location": location,
            "outside_window_reason": reason})

    def booked(self, round_no=1, days=2, **extra):
        response = self.schedule(round_no, days, **extra)
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def move(self, row, days=None, location=None, user=ADVISOR, reason=None, updated_at=None):
        self.sign_in(user, "advisor")
        return self.client.patch(f"/advisors/me/visits/{row['visit_id']}", json={
            "visit_at": row["visit_at"] if days is None else self.at(days),
            "location": location or row["location"], "outside_window_reason": reason,
            "updated_at": updated_at or row["updated_at"]})

    def cancel(self, row, reason="บริษัทไม่ว่าง", user=ADVISOR):
        self.sign_in(user, "advisor")
        return self.client.post(f"/advisors/me/visits/{row['visit_id']}/cancel",
                                json={"reason": reason, "updated_at": row["updated_at"]})

    def report(self, row, send=True, user=ADVISOR, **fields):
        self.sign_in(user, "advisor")
        url = f"/advisors/me/visits/{row['visit_id']}/report"
        body = {**REPORT, **fields}
        return self.client.post(f"{url}/submit", json=body) if send else self.client.put(url, json=body)

    def attach_file(self, row, name="photo.pdf", content=PDF, kind="application/pdf", user=ADVISOR):
        self.sign_in(user, "advisor")
        return self.client.post(f"/advisors/me/visits/{row['visit_id']}/files", files={"file": (name, content, kind)})

    def advised(self, user=ADVISOR):
        self.sign_in(user, "advisor")
        response = self.client.get("/advisors/me/visits")
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def advisor_sees(self, round_no=1, user=ADVISOR):
        return self.advised(user)[0]["rounds"][round_no - 1]["visit"]

    def mine(self, code=ME):
        self.sign_in(code, "student")
        response = self.client.get("/students/me/visits")
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def seen(self, round_no=1):
        return self.mine()["rounds"][round_no - 1]["visit"]

    def acknowledge(self, row, code=ME):
        self.sign_in(code, "student")
        return self.client.post(f"/students/me/visits/{row['visit_id']}/acknowledge",
                                json={"visit_at": row["visit_at"], "location": row["location"]})

    def ask_again(self, row, reason="ติดสอบ", code=ME):
        self.sign_in(code, "student")
        return self.client.post(f"/students/me/visits/{row['visit_id']}/reschedule-request",
                                json={"visit_at": row["visit_at"], "location": row["location"], "reason": reason})

    def mentored(self, user=MENTOR):
        self.sign_in(user, "mentor")
        response = self.client.get("/mentors/me/visits")
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def staff_reopen(self, row, reason="พิมพ์ผิด"):
        self.sign_in(STAFF, "staff")
        return self.client.post(f"/staffs/visits/{row['visit_id']}/reopen", json={"reason": reason})

    def settings(self, **values):
        self.sign_in(STAFF, "staff")
        body = {key: None for key in ("round1_starts_on", "round1_ends_on", "round2_starts_on", "round2_ends_on")}
        body.update({key: str(value) for key, value in values.items()})
        return self.client.put("/staffs/visit-settings", json=body)

    def actions(self):
        return [row.action_code for row in self.rows(AuditLog)]

    def change_advisor(self):
        with self.SessionLocal() as db:
            staff = db.query(Staff).one()
            old = db.query(AdvisorStudentAssignment).filter_by(student_id=1, status="active").one()
            old.status, old.end_reason = "ended", "x"
            old.ended_at, old.ended_by_staff_id = datetime.now(timezone.utc), staff.staff_id
            db.flush()
            db.add(AdvisorStudentAssignment(assignment_id=uuid4(), student_id=1, advisor_id=self.advisor2_id,
                                            assigned_by_staff_id=staff.staff_id))
            db.commit()


class ScheduleTests(VisitsTestCase):
    def test_advisor_schedules_and_everyone_sees_their_own_slice(self):
        row = self.booked()
        self.assertEqual((row["round_no"], row["status"], row["waiting_new_date"], row["email_failed"]),
                         (1, "scheduled", False, False))
        listed = self.advised()
        self.assertEqual(len(listed), 1)
        self.assertEqual((listed[0]["student_code"], listed[0]["company_name"], listed[0]["complete"]),
                         (ME, "บริษัท ตัวอย่าง", False))
        self.assertIsNone(listed[0]["rounds"][1]["visit"])

        student = self.mine()
        self.assertEqual((student["advisor_name"], student["advisor_email"]), ("มาลี ใจดี", ADVISOR_MAIL))
        self.assertEqual(student["rounds"][0]["visit"]["location"], "ห้องประชุมบริษัท")
        mentor = self.mentored()
        self.assertEqual(mentor[0]["rounds"][0]["visit"]["location"], "ห้องประชุมบริษัท")
        self.assertEqual(sorted(to for to, _, _ in self.mail), sorted([STUDENT_MAIL, MENTOR_MAIL]))
        self.assertIn("visit.schedule", self.actions())

    def test_a_round_is_scheduled_once(self):
        self.booked()
        self.assertRefused(self.schedule(), "already_scheduled")
        self.assertEqual(len(self.rows(CoopVisit)), 1)

    def test_round_two_needs_round_one_and_must_be_later(self):
        self.assertRefused(self.schedule(2), "round_order")
        first = self.booked(1, 3)
        self.assertRefused(self.schedule(2, 2), "round_order")
        second = self.booked(2, 5)
        self.assertRefused(self.move(first, 6), "round_order")
        self.assertRefused(self.move(second, 1), "round_order")
        self.assertRefused(self.cancel(first), "round_order")
        self.assertEqual(self.cancel(second).status_code, 200)
        self.assertEqual(self.cancel(first).status_code, 200)

    def test_a_cancelled_round_can_be_scheduled_again(self):
        row = self.booked()
        self.mail.clear()
        self.assertRefused(self.cancel(row, reason="  "), "reason_required", 422)
        self.assertEqual(self.cancel(row).status_code, 200)
        self.assertIsNone(self.advisor_sees())
        self.assertEqual(sorted(to for to, _, _ in self.mail), sorted([STUDENT_MAIL, MENTOR_MAIL]))
        self.assertNotIn("บริษัทไม่ว่าง", self.mail[0][2])
        self.booked()
        self.assertEqual(sorted(v.status for v in self.rows(CoopVisit)), ["cancelled", "scheduled"])

    def test_outside_the_round_window_needs_a_reason(self):
        first, last = self.today - timedelta(days=10), self.today - timedelta(days=5)
        self.assertEqual(self.settings(round1_starts_on=first, round1_ends_on=last).status_code, 200)
        self.assertRefused(self.schedule(), "outside_window", 422)
        row = self.booked(reason="บริษัทว่างวันเดียว")
        self.assertEqual(row["outside_window_reason"], "บริษัทว่างวันเดียว")
        moved = self.move(row, days=-6)
        self.assertEqual(moved.status_code, 200, moved.text)
        self.assertIsNone(moved.json()["outside_window_reason"])

    def test_the_window_counts_the_bangkok_day(self):
        day = self.today + timedelta(days=2)
        self.assertEqual(self.settings(round1_starts_on=day, round1_ends_on=day).status_code, 200)
        # 00:30 in Bangkok is still the day before in UTC.
        self.assertIsNone(self.booked(visit_at=self.at(2, 0, 30))["outside_window_reason"])

    def test_a_visit_stays_inside_the_placement(self):
        self.assertRefused(self.schedule(days=30), "outside_placement", 422)
        self.assertRefused(self.schedule(days=-20), "outside_placement", 422)
        self.change(Internship, start_date=None, end_date=None)
        self.assertEqual(self.schedule(days=30).status_code, 201)

    def test_a_past_visit_is_recorded_without_mail(self):
        self.booked(days=-2)
        self.assertEqual(self.mail, [])

    def test_a_failed_mail_keeps_the_save(self):
        self.mail_works = False
        self.assertTrue(self.booked()["email_failed"])
        self.assertEqual(len(self.rows(CoopVisit)), 1)

    def test_a_closed_placement_takes_no_new_visit_but_a_waiting_report(self):
        row = self.booked(days=-1)
        self.change(Internship, status="closed", closed_at=datetime.now(timezone.utc),
                    closed_by_staff_id=self.rows(Staff)[0].staff_id)
        self.assertRefused(self.schedule(2), "read_only")
        self.assertRefused(self.move(row, 1), "read_only")
        self.assertEqual(self.report(row).status_code, 200)

    def test_only_the_assigned_advisor(self):
        row = self.booked(days=-1)
        self.assertEqual(self.advised(ADVISOR2), [])
        for response in (self.schedule(2, user=ADVISOR2), self.move(row, 1, user=ADVISOR2),
                         self.cancel(row, user=ADVISOR2), self.report(row, user=ADVISOR2),
                         self.attach_file(row, user=ADVISOR2)):
            self.assertEqual(response.status_code, 403, response.text)

    def test_after_an_advisor_change_the_new_one_takes_over(self):
        done = self.booked(1, -3)
        self.assertEqual(self.report(done).status_code, 200)
        waiting = self.booked(2, 3)
        self.change_advisor()
        self.assertEqual(self.advised(ADVISOR), [])
        self.assertEqual(self.move(waiting, 4, user=ADVISOR).status_code, 403)
        first = self.advisor_sees(1, ADVISOR2)
        self.assertEqual((first["findings"], first["author_name"]), (REPORT["findings"], "มาลี ใจดี"))
        self.assertEqual(self.mine()["advisor_name"], "สมชาย ใจดี")
        # A reopened report re-sent by the new advisor keeps its author.
        self.assertEqual(self.staff_reopen(first).status_code, 200)
        self.assertEqual(self.report(first, user=ADVISOR2, findings="แก้แล้ว").json()["author_name"], "มาลี ใจดี")
        self.assertEqual(self.move(self.advisor_sees(2, ADVISOR2), 4, user=ADVISOR2).status_code, 200)

    def test_a_stale_change_is_refused(self):
        row = self.booked()
        self.assertEqual(self.acknowledge(self.seen()).status_code, 200)
        self.assertRefused(self.move(row, 4), "changed")


class ReportTests(VisitsTestCase):
    def test_a_report_is_sent_only_after_the_visit_and_then_locked(self):
        later = self.booked(days=2)
        self.assertEqual(self.report(later, send=False).status_code, 200)
        self.assertRefused(self.report(later), "too_early")
        past = self.move(self.advisor_sees(), days=-1).json()
        self.assertRefused(self.report(past, student_progress="  "), "incomplete", 422)
        sent = self.report(past, mentor_notes="")
        self.assertEqual((sent.status_code, sent.json()["status"]), (200, "completed"), sent.text)
        done = sent.json()
        for response in (self.report(done, send=False), self.move(done, -2), self.cancel(done),
                         self.attach_file(done)):
            self.assertEqual(response.status_code, 409, response.text)
        self.assertIn("visit.report.submit", self.actions())

    def test_complete_only_when_both_rounds_are_sent(self):
        first, second = self.booked(1, -3), self.booked(2, -1)
        self.report(first)
        self.assertFalse(self.advised()[0]["complete"])
        self.report(second)
        self.assertTrue(self.advised()[0]["complete"])
        self.assertTrue(self.mine()["complete"])

    def test_a_reopened_report_can_be_edited_but_not_moved(self):
        done = self.report(self.booked(days=-1)).json()
        self.assertRefused(self.staff_reopen(done, "  "), "reason_required", 422)
        opened = self.staff_reopen(done)
        self.assertEqual(opened.status_code, 200, opened.text)
        row = opened.json()
        self.assertEqual((row["status"], row["findings"], row["waiting_new_date"]),
                         ("scheduled", REPORT["findings"], False))
        self.assertIsNotNone(row["submitted_at"])
        self.assertRefused(self.move(row, 1), "locked")
        self.assertRefused(self.cancel(row), "locked")
        self.assertRefused(self.acknowledge(self.seen()), "locked")
        self.assertRefused(self.ask_again(self.seen()), "locked")
        self.assertEqual(self.report(row, findings="แก้แล้ว").json()["status"], "completed")
        # Sent again: locked like the first time.
        self.assertRefused(self.move(self.advisor_sees(), 1), "locked")
        reopen_row = [r for r in self.rows(AuditLog) if r.action_code == "visit.reopen"][0]
        self.assertEqual(reopen_row.details, {"reason": "พิมพ์ผิด"})

    def test_report_text_never_reaches_the_audit_log(self):
        done = self.report(self.booked(days=-1)).json()
        self.staff_reopen(done)
        self.report(done, send=False, findings="ลับมาก")
        self.report(done, findings="ลับมาก")
        written = " ".join(str(row.details) for row in self.rows(AuditLog))
        self.assertNotIn("ลับมาก", written)
        self.assertNotIn(REPORT["mentor_notes"], written)

    def test_attachments_are_limited_and_private(self):
        row = self.booked(days=-1)
        self.assertRefused(self.attach_file(row, "a.txt", b"hello", "text/plain"), "file", 422)
        self.assertEqual(self.stored, {})
        files = [self.attach_file(row, f"{n}.pdf").json() for n in range(5)]
        self.assertRefused(self.attach_file(row, "6.pdf"), "too_many_files")
        self.assertEqual((len(self.rows(CoopVisitFile)), len(self.stored) - len(self.deleted)), (5, 5))
        self.assertEqual([f["file_name"] for f in self.advisor_sees()["files"]], [f"{n}.pdf" for n in range(5)])

        first = files[0]["file_id"]
        self.sign_in(ADVISOR, "advisor")
        self.assertIn("signed.example", self.client.get(f"/advisors/me/visit-files/{first}").json()["download_url"])
        self.sign_in(ADVISOR2, "advisor")
        self.assertEqual(self.client.get(f"/advisors/me/visit-files/{first}").status_code, 403)
        for subject, role in ((ME, "student"), (MENTOR, "mentor")):
            self.sign_in(subject, role)
            for prefix in ("advisors/me", "staffs"):
                self.assertEqual(self.client.get(f"/{prefix}/visit-files/{first}").status_code, 403)
        self.sign_in(STAFF, "staff")
        self.assertEqual(self.client.get(f"/staffs/visit-files/{first}").status_code, 200)

        self.sign_in(ADVISOR, "advisor")
        removed = self.client.delete(f"/advisors/me/visits/{row['visit_id']}/files/{first}")
        self.assertEqual(removed.status_code, 204, removed.text)
        self.assertEqual(len(self.rows(CoopVisitFile)), 4)
        self.report(row)
        self.sign_in(ADVISOR, "advisor")
        locked = self.client.delete(f"/advisors/me/visits/{row['visit_id']}/files/{files[1]['file_id']}")
        self.assertEqual(locked.status_code, 409, locked.text)


class StudentTests(VisitsTestCase):
    def test_students_and_mentors_get_no_report(self):
        row = self.booked(days=-1)
        self.attach_file(row)
        self.report(row)
        for body in (self.mine()["rounds"][0]["visit"], self.mentored()[0]["rounds"][0]["visit"]):
            self.assertEqual(SECRET_KEYS & set(body), set(), body)
            self.assertNotIn(REPORT["findings"], str(body))

    def test_the_acknowledgement_is_cleared_when_date_or_place_changes(self):
        self.booked()
        self.assertEqual(self.acknowledge(self.seen()).status_code, 200)
        self.assertIsNotNone(self.advisor_sees()["acknowledged_at"])
        self.assertIsNone(self.move(self.advisor_sees(), location="ออนไลน์").json()["acknowledged_at"])

    def test_acknowledging_an_old_appointment_is_refused(self):
        row = self.booked()
        old = self.seen()
        self.move(row, 4)
        self.assertRefused(self.acknowledge(old), "changed")
        self.assertRefused(self.ask_again(old), "changed")

    def test_a_report_draft_does_not_disturb_the_student(self):
        row = self.booked()
        shown = self.seen()
        self.report(row, send=False)
        self.assertEqual(self.acknowledge(shown).status_code, 200)

    def test_one_request_per_round_and_the_advisor_is_told(self):
        self.booked()
        self.mail.clear()
        self.assertRefused(self.ask_again(self.seen(), reason=" "), "reason_required", 422)
        asked = self.ask_again(self.seen())
        self.assertEqual(asked.status_code, 200, asked.text)
        self.assertEqual((asked.json()["waiting_new_date"], asked.json()["can_request"]), (True, False))
        self.assertEqual([to for to, _, _ in self.mail], [ADVISOR_MAIL])
        self.assertIn("ติดสอบ", self.mail[0][2])
        self.assertNotIn("reschedule_reason", self.mentored()[0]["rounds"][0]["visit"])
        self.assertRefused(self.ask_again(self.seen()), "already_requested")
        # Cancelling and booking again does not give a second one.
        self.cancel(self.advisor_sees())
        self.booked()
        self.assertFalse(self.seen()["can_request"])
        self.assertRefused(self.ask_again(self.seen()), "already_requested")

    def test_no_request_once_the_time_has_passed(self):
        self.booked(days=-1)
        self.assertRefused(self.ask_again(self.seen()), "too_late")

    def test_the_advisor_answers_with_a_new_date_or_keeps_it(self):
        self.booked(1, 2)
        self.ask_again(self.seen())
        moved = self.move(self.advisor_sees(), 4).json()
        self.assertFalse(moved["waiting_new_date"])
        self.assertIsNotNone(moved["reschedule_answered_at"])

        self.booked(2, 6)
        self.ask_again(self.seen(2))
        self.sign_in(ADVISOR, "advisor")
        row = self.advisor_sees(2)
        kept = self.client.post(f"/advisors/me/visits/{row['visit_id']}/keep-date",
                                json={"updated_at": row["updated_at"]})
        self.assertEqual(kept.status_code, 200, kept.text)
        self.assertEqual((kept.json()["waiting_new_date"], kept.json()["visit_at"]), (False, row["visit_at"]))
        again = self.client.post(f"/advisors/me/visits/{row['visit_id']}/keep-date",
                                 json={"updated_at": kept.json()["updated_at"]})
        self.assertRefused(again, "no_request")

    def test_sending_the_report_closes_an_open_request(self):
        row = self.booked(days=2)
        self.ask_again(self.seen())
        with self.SessionLocal() as db:
            db.query(CoopVisit).update({"visit_at": datetime.now(timezone.utc) - timedelta(hours=1)})
            db.commit()
        sent = self.report(row)
        self.assertEqual(sent.status_code, 200, sent.text)
        self.assertEqual((sent.json()["waiting_new_date"], sent.json()["status"]), (False, "completed"))
        self.assertIsNotNone(sent.json()["reschedule_answered_at"])

    def test_dates_moved_past_a_visit_wait_for_a_new_one(self):
        self.booked(days=2)
        self.change(Internship, end_date=self.today)
        self.assertTrue(self.advisor_sees()["waiting_new_date"])
        self.assertTrue(self.seen()["waiting_new_date"])

    def test_another_students_visit_is_not_found(self):
        row = self.booked()
        self.sign_in(OTHER, "student")
        self.assertEqual(self.acknowledge(row, OTHER).status_code, 404)
        self.assertEqual(self.mine(OTHER)["rounds"], [])

    def test_an_ended_mentor_sees_nothing(self):
        self.booked()
        self.change(MentorAssignment, status="ended", ended_at=datetime.now(timezone.utc), end_reason="x",
                    ended_by_staff_id=self.rows(Staff)[0].staff_id)
        self.assertEqual(self.mentored(), [])
        self.assertEqual(self.mentored(MENTOR2), [])


class StaffTests(VisitsTestCase):
    def test_staff_read_everything_but_cannot_schedule(self):
        row = self.booked(days=-1)
        self.report(row)
        self.sign_in(STAFF, "staff")
        listed = self.client.get("/staffs/visits").json()
        self.assertEqual((listed[0]["advisor_name"], listed[0]["rounds"][0]["visit"]["findings"]),
                         ("มาลี ใจดี", REPORT["findings"]))
        self.assertEqual(self.client.post("/staffs/visits", json={}).status_code, 405)
        refused = self.client.post(f"/advisors/me/internships/{self.internship}/visits",
                                   json={"round_no": 2, "visit_at": self.at(3), "location": "ออนไลน์"})
        self.assertEqual(refused.status_code, 403, refused.text)

    def test_window_settings_need_both_dates_in_order(self):
        self.assertEqual(self.settings(round1_starts_on=self.today).status_code, 422)
        self.assertEqual(self.settings(round2_starts_on=self.today,
                                       round2_ends_on=self.today - timedelta(days=1)).status_code, 422)
        self.assertEqual(self.settings(round2_starts_on=self.today, round2_ends_on=self.today).status_code, 200)
        self.sign_in(STAFF, "staff")
        self.assertEqual(self.client.get("/staffs/visit-settings").json()["round2_starts_on"], str(self.today))
        self.assertEqual(self.advised()[0]["rounds"][1]["window_ends_on"], str(self.today))
        self.assertIsNone(self.rows(CwieSetting)[0].visit_round1_starts_on)
        self.assertIn("cwie_settings.visit_windows", self.actions())

    def test_the_database_refuses_half_a_window(self):
        # A CHECK that comes out NULL passes, so both ends are named.
        for half in ({"visit_round1_starts_on": self.today}, {"visit_round2_ends_on": self.today}):
            with self.subTest(half=half), self.assertRaises(IntegrityError):
                self.add(CwieSetting(academic_year_id=self.year, **half))


if __name__ == "__main__":
    unittest.main()
