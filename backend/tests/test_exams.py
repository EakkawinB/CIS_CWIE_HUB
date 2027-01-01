"""Module 8a: exam rooms, rounds, sessions, committees, slots and exam files (R2, R11, R12).

Rules marked (Qn) are provisional: question n of the module 8 plan is still open.
Offline: SQLite in memory, sign-in overridden, Storage and e-mail replaced by recorders.
"""

import io
import re
import unittest
import zipfile
from datetime import time, timedelta
from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from starlette.routing import Match

from tests.test_weeks import ADVISOR, ADVISOR2, ME, MENTOR, OTHER, PDF, STAFF, WeeksTestCase

from app.core.dependencies import get_current_user
from app.database import get_db
from app.main import app as main_app
from app.models.application import StudentApplication
from app.models.advisor_assignment import AdvisorStudentAssignment
from app.models.audit_log import AuditLog
from app.models.cwie_setting import CwieSetting
from app.models.exam import ExamCommittee, ExamDocument, ExamSession, ExamSlot, Room
from app.models.internship import Internship
from app.models.staff import Staff
from app.routers import exam as router
from app.services import application_service, exam_service, student_document_service

exam_app = FastAPI()
exam_app.include_router(router.router)

STUDENT_MAIL = f"s{ME}@email.kmutnb.ac.th"
OTHER_MAIL = f"s{OTHER}@email.kmutnb.ac.th"
ADVISOR_MAIL = f"{ADVISOR.hex}@kmutnb.ac.th"
ADVISOR2_MAIL = f"{ADVISOR2.hex}@kmutnb.ac.th"
STAFF_MAIL = f"{STAFF.hex}@kmutnb.ac.th"
PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation"


def office_bytes(folder: str) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr(f"{folder}slide1.xml", "<a/>")
    return buffer.getvalue()


class ExamTestCase(WeeksTestCase):
    def setUp(self):
        super().setUp()
        exam_app.dependency_overrides[get_db] = self._db
        self.addCleanup(exam_app.dependency_overrides.clear)
        self.client = TestClient(exam_app)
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
            patcher = patch.object(student_document_service, name, fake)
            patcher.start()
            self.addCleanup(patcher.stop)

        # The second student has a placement too.
        first = self.rows(Internship)[0]
        self.internship2 = uuid4()
        self.add(Internship(internship_id=self.internship2, application_id=uuid4(), student_id=2,
                            position_id=first.position_id, status="placed"))
        self.day = self.today + timedelta(days=10)

    def _db(self):
        db = self.SessionLocal()
        try:
            yield db
        finally:
            db.close()

    def sign_in(self, subject, role):
        exam_app.dependency_overrides[get_current_user] = lambda: {
            "sub": str(subject), "role": role, "user_id": str(subject)}

    def staff(self):
        self.sign_in(STAFF, "staff")

    def actions(self):
        return [row.action_code for row in self.rows(AuditLog)]

    def assertRefused(self, response, code, status=409):
        self.assertEqual(response.status_code, status, response.text)
        self.assertEqual(response.json()["detail"]["code"], code, response.text)

    def ok(self, response, status=200):
        self.assertEqual(response.status_code, status, response.text)
        return response.json()

    # -- helpers ---------------------------------------------------------

    def room(self, code="CIS-301", **extra):
        self.staff()
        return self.client.post("/staffs/exam/rooms", json={"room_code": code, "capacity": 30, **extra})

    def new_room(self, code="CIS-301", **extra):
        return self.ok(self.room(code, **extra), 201)

    def round(self, order=1, name=None):
        self.staff()
        return self.client.post("/staffs/exam/rounds", json={"name": name or f"รอบ {order}", "round_order": order})

    def new_round(self, order=1):
        return self.ok(self.round(order), 201)

    def members(self, chair=ADVISOR, *others):
        rows = [{"user_id": str(chair), "committee_role": "chair"}] if chair else []
        return rows + [{"user_id": str(user), "committee_role": "member"} for user in (others or (ADVISOR2,))]

    def session(self, round_, room, days=10, start="13:00", end="16:00", committee=None):
        self.staff()
        return self.client.post("/staffs/exam/sessions", json={
            "round_id": round_["round_id"], "room_id": room["room_id"],
            "exam_date": str(self.today + timedelta(days=days)), "start_time": start, "end_time": end,
            "committee": self.members() if committee is None else committee})

    def new_session(self, round_=None, room=None, **extra):
        round_ = round_ or self.new_round()
        room = room or self.new_room()
        return self.ok(self.session(round_, room, **extra), 201)

    def slot(self, session, internship=None, start="13:00", end="13:30"):
        self.staff()
        return self.client.post(f"/staffs/exam/sessions/{session['session_id']}/slots", json={
            "internship_id": str(internship or self.internship), "start_time": start, "end_time": end})

    def new_slot(self, session, internship=None, start="13:00", end="13:30"):
        """The session with the slot in it."""
        return self.ok(self.slot(session, internship, start, end), 201)

    def publish(self, session):
        self.staff()
        return self.client.post(f"/staffs/exam/sessions/{session['session_id']}/publish")

    def published(self, **extra):
        """A published session with my slot in it."""
        session = self.new_session(**extra)
        self.new_slot(session)
        return self.ok(self.publish(session))

    def committee(self, session, committee, reason=None):
        self.staff()
        return self.client.put(f"/staffs/exam/sessions/{session['session_id']}/committee",
                               json={"members": committee, "reason": reason})

    def edit(self, session, **changes):
        self.staff()
        body = {key: session[key] for key in ("exam_date", "start_time", "end_time", "updated_at")}
        body["room_id"] = session["room"]["room_id"]
        return self.client.put(f"/staffs/exam/sessions/{session['session_id']}", json={**body, **changes})

    def cancel_session(self, session, reason=None):
        self.staff()
        return self.client.post(f"/staffs/exam/sessions/{session['session_id']}/cancel", json={"reason": reason})

    def move_slot(self, slot_id, session, start="14:00", end="14:30"):
        self.staff()
        return self.client.put(f"/staffs/exam/slots/{slot_id}", json={
            "session_id": session["session_id"], "start_time": start, "end_time": end})

    def cancel_slot(self, slot_id, reason=None):
        self.staff()
        return self.client.post(f"/staffs/exam/slots/{slot_id}/cancel", json={"reason": reason})

    def sessions(self):
        self.staff()
        return self.ok(self.client.get("/staffs/exam/sessions"))

    def mine(self, code=ME):
        self.sign_in(code, "student")
        return self.ok(self.client.get("/students/me/exam"))

    def my_slot(self, round_no=1, code=ME):
        return self.mine(code)["rounds"][round_no - 1]["slot"]

    def upload(self, slot, name="slides.pdf", content=PDF, kind="application/pdf", code=ME):
        self.sign_in(code, "student")
        return self.client.post(f"/students/me/exam/slots/{slot['slot_id']}/documents",
                                files={"file": (name, content, kind)})

    def sat(self, user=ADVISOR, role="advisor"):
        self.sign_in(user, role)
        return self.ok(self.client.get("/exam/committee/sessions"))


class RoomTests(ExamTestCase):
    def test_staff_add_and_edit_a_room(self):
        room = self.new_room(building="อาคาร 78", equipment="โปรเจกเตอร์")
        self.assertEqual((room["room_code"], room["capacity"], room["is_active"]), ("CIS-301", 30, True))
        self.staff()
        changed = self.ok(self.client.put(f"/staffs/exam/rooms/{room['room_id']}", json={
            "room_code": "CIS-301", "capacity": 40, "is_active": False}))
        self.assertEqual((changed["capacity"], changed["is_active"]), (40, False))
        self.assertIn("exam.room_create", self.actions())
        self.assertIn("exam.room_update", self.actions())

    def test_room_code_is_unique_in_any_letter_case(self):
        self.new_room()
        self.assertRefused(self.room("cis-301"), "room_code_taken")

    def test_online_room_needs_a_link_and_may_have_no_capacity(self):  # (Q9)
        self.assertEqual(self.room("online", is_online=True, capacity=None).status_code, 422)
        self.assertEqual(self.room("CIS-1", capacity=None).status_code, 422)
        self.assertEqual(self.room("CIS-2", capacity=0).status_code, 422)
        self.assertEqual(self.room("x", is_online=True, meeting_url="ftp://x", capacity=None).status_code, 422)
        room = self.new_room("online", is_online=True, meeting_url="https://meet.example/a", capacity=None)
        self.assertIsNone(room["capacity"])

    def test_only_staff_manage_exams(self):
        for subject, role in ((ADVISOR, "advisor"), (ME, "student"), (MENTOR, "mentor")):
            self.sign_in(subject, role)
            self.assertEqual(self.client.get("/staffs/exam/rooms").status_code, 403, role)
            self.assertEqual(self.client.get("/staffs/exam/sessions").status_code, 403, role)


class RoundTests(ExamTestCase):
    def test_rounds_have_a_unique_order_and_only_unused_ones_go(self):
        first = self.new_round(1)
        second = self.new_round(2)
        self.assertRefused(self.round(1, "อีกรอบ"), "round_order_taken")
        self.new_session(first)
        self.staff()
        self.assertEqual([row["round_order"] for row in self.ok(self.client.get("/staffs/exam/rounds"))], [1, 2])
        self.assertRefused(self.client.delete(f"/staffs/exam/rounds/{first['round_id']}"), "round_in_use")
        self.assertEqual(self.client.delete(f"/staffs/exam/rounds/{second['round_id']}").status_code, 204)


class SessionTests(ExamTestCase):
    def test_a_draft_is_for_staff_only(self):
        session = self.new_session()
        self.assertEqual((session["status"], session["ready"], len(session["committee"])), ("draft", True, 2))
        self.assertEqual(session["committee"][0]["name"], "มาลี ใจดี")
        self.new_slot(session)
        self.assertIsNone(self.my_slot())
        self.assertEqual(self.sat(), [])
        self.assertEqual(self.mail, [])

    def test_one_room_holds_one_session_at_a_time(self):
        round_, room = self.new_round(), self.new_room()
        first = self.new_session(round_, room, start="09:00", end="12:00", committee=[])
        self.assertRefused(self.session(round_, room, start="11:00", end="13:00", committee=[]), "room_busy")
        self.new_session(round_, room, start="12:00", end="13:00", committee=[])  # back to back
        self.ok(self.cancel_session(first))
        self.new_session(round_, room, start="09:00", end="12:00", committee=[])

    def test_end_must_be_after_start(self):
        self.assertEqual(self.session(self.new_round(), self.new_room(), start="12:00", end="12:00").status_code, 422)

    def test_an_unused_room_is_refused(self):  # (Q15)
        round_ = self.new_round()
        room = self.new_room(is_active=False)
        self.assertRefused(self.session(round_, room), "room_inactive")

    def test_committee_rules(self):
        round_, room = self.new_round(), self.new_room()
        two_chairs = [{"user_id": str(ADVISOR), "committee_role": "chair"}, {"user_id": str(ADVISOR2), "committee_role": "chair"}]
        self.assertRefused(self.session(round_, room, committee=two_chairs), "one_chair")
        twice = [{"user_id": str(ADVISOR), "committee_role": "chair"}, {"user_id": str(ADVISOR), "committee_role": "member"}]
        self.assertRefused(self.session(round_, room, committee=twice), "member_twice")
        self.assertRefused(self.session(round_, room, committee=self.members(ADVISOR, MENTOR)), "not_eligible")
        # Staff may sit (R2).
        self.new_session(round_, room, committee=self.members(ADVISOR, STAFF))

    def test_a_person_cannot_sit_in_two_places_at_once(self):
        round_, room, other = self.new_round(), self.new_room(), self.new_room("CIS-302")
        self.new_session(round_, room, start="13:00", end="15:00")
        response = self.session(round_, other, start="14:00", end="16:00", committee=self.members(ADVISOR, STAFF))
        self.assertRefused(response, "committee_busy")
        self.assertIn("มาลี", response.json()["detail"]["message"])

    def test_publishing_needs_a_chair_and_a_member(self):
        round_, room = self.new_round(), self.new_room()
        lonely = self.new_session(round_, room, committee=[{"user_id": str(ADVISOR), "committee_role": "chair"}])
        self.assertFalse(lonely["ready"])
        self.assertRefused(self.publish(lonely), "committee_incomplete")

    def test_publishing_tells_students_and_committee_once(self):  # (Q23)
        session = self.new_session()
        self.new_slot(session)
        result = self.ok(self.publish(session))
        self.assertEqual((result["status"], result["email_failed"]), ("published", 0))
        self.assertEqual(sorted(to for to, _, _ in self.mail),
                         sorted([STUDENT_MAIL, ADVISOR_MAIL, ADVISOR2_MAIL]))
        self.assertIn("CIS-301", self.mail[0][2])
        self.assertRefused(self.publish(session), "already_published")
        self.assertEqual(len(self.mail), 3)
        self.assertIn("exam.session_publish", self.actions())

    def test_mail_that_fails_does_not_undo_publishing(self):
        session = self.new_session()
        self.mail_works = False
        result = self.ok(self.publish(session))
        self.assertEqual((result["status"], result["email_failed"]), ("published", 2))

    def test_removing_a_member_after_publishing_needs_a_reason(self):  # (Q42)
        session = self.published()
        self.assertRefused(self.committee(session, self.members(ADVISOR, STAFF)), "reason_required", 422)
        self.assertRefused(self.committee(session, [{"user_id": str(ADVISOR), "committee_role": "chair"}], "ป่วย"),
                           "committee_incomplete")
        self.mail.clear()
        result = self.ok(self.committee(session, self.members(ADVISOR, STAFF), "ป่วย"))
        self.assertEqual([member["name"] for member in result["committee"]], ["มาลี ใจดี", "ฝ่าย สหกิจ"])
        self.assertEqual([to for to, _, _ in self.mail], [STAFF_MAIL])
        removed = [row for row in self.rows(ExamCommittee) if row.removed_at is not None]
        self.assertEqual([row.removed_reason for row in removed], ["ป่วย"])
        self.assertEqual(self.sat(ADVISOR2), [])
        self.assertEqual(len(self.sat(STAFF, "staff")), 1)

    def test_the_chair_can_change(self):
        session = self.new_session()
        result = self.ok(self.committee(session, self.members(ADVISOR2, ADVISOR)))
        self.assertEqual({member["user_id"]: member["committee_role"] for member in result["committee"]},
                         {str(ADVISOR2): "chair", str(ADVISOR): "member"})
        # A draft keeps no trace of who was left out.
        self.ok(self.committee(session, self.members(ADVISOR2, STAFF)))
        self.assertEqual(len(self.rows(ExamCommittee)), 2)

    def test_editing_a_published_session_keeps_slots_inside_and_tells_everyone(self):  # (Q21)
        session = self.published()
        self.assertRefused(self.edit(session, start_time="14:00"), "slot_outside_session")
        self.mail.clear()
        result = self.ok(self.edit(session, exam_date=str(self.today + timedelta(days=11))))
        self.assertEqual(result["exam_date"], str(self.today + timedelta(days=11)))
        self.assertEqual(len(self.mail), 3)
        self.assertRefused(self.edit(session, end_time="17:00"), "changed")  # stale updated_at

    def test_cancelling_a_published_session_needs_a_reason(self):  # (Q22)
        session = self.published()
        self.assertRefused(self.cancel_session(session), "reason_required", 422)
        self.mail.clear()
        result = self.ok(self.cancel_session(session, "ห้องปิดซ่อม"))
        self.assertEqual((result["status"], result["cancel_reason"]), ("cancelled", "ห้องปิดซ่อม"))
        self.assertEqual([row.status for row in self.rows(ExamSlot)], ["cancelled"])
        self.assertEqual(len(self.mail), 3)
        self.assertIsNone(self.my_slot())

    def test_cancelling_a_draft_removes_it(self):
        session = self.new_session()
        self.new_slot(session)
        self.assertIsNone(self.ok(self.cancel_session(session)))
        self.assertEqual((self.rows(ExamSession), self.rows(ExamCommittee), self.rows(ExamSlot)), ([], [], []))

    def test_an_advisor_on_their_own_students_committee_is_flagged(self):  # R12
        session = self.new_session()
        session = self.new_slot(session)
        self.assertEqual(session["slots"][0]["warnings"], ["advisor_on_committee"])


class SlotTests(ExamTestCase):
    def test_a_slot_sits_inside_its_session_and_beside_the_others(self):
        session = self.new_session()
        self.assertRefused(self.slot(session, start="12:30", end="13:30"), "slot_outside_session")
        self.new_slot(session)
        self.assertRefused(self.slot(session, self.internship2, "13:15", "13:45"), "slot_busy")
        result = self.new_slot(session, self.internship2, "13:30", "14:00")
        self.assertEqual([row["student_code"] for row in result["slots"]], [ME, OTHER])

    def test_one_slot_per_student_per_round(self):
        round_, room = self.new_round(), self.new_room()
        first = self.new_session(round_, room)
        second = self.new_session(round_, room, days=11)
        self.new_slot(first)
        self.assertRefused(self.slot(second), "already_scheduled")
        self.staff()
        waiting = self.ok(self.client.get(f"/staffs/exam/rounds/{round_['round_id']}/unscheduled"))
        self.assertEqual([row["student_code"] for row in waiting], [OTHER])

    def test_round_two_comes_after_round_one(self):  # (Q19)
        one, two, room = self.new_round(1), self.new_round(2), self.new_room()
        late = self.new_session(two, room, days=20)
        self.new_slot(late)  # round 2 may be booked first
        after = self.new_session(one, room, days=21, committee=[])
        self.assertRefused(self.slot(after), "round_order")
        before = self.new_session(one, room, days=9, committee=[])
        self.new_slot(before)
        self.assertRefused(self.edit(before, exam_date=str(self.today + timedelta(days=30))), "round_order")

    def test_only_a_confirmed_placement_can_be_booked(self):  # (Q18)
        session = self.new_session()
        self.assertRefused(self.slot(session, uuid4()), "not_eligible", 404)
        with self.SessionLocal() as db:
            row = db.get(Internship, self.internship)
            staff = db.query(Staff).one()
            row.status, row.cancel_reason = "cancelled", "x"
            row.closed_at, row.closed_by_staff_id = row.placed_at, staff.staff_id
            db.commit()
        self.assertRefused(self.slot(session), "not_eligible", 404)

    def test_moving_a_slot_keeps_its_files(self):
        round_, room = self.new_round(), self.new_room()
        first = self.new_session(round_, room)
        self.new_slot(first)
        self.ok(self.publish(first))
        slot = self.my_slot()
        self.ok(self.upload(slot), 201)
        draft = self.new_session(round_, room, days=11)
        self.assertRefused(self.move_slot(slot["slot_id"], draft), "target_not_published")
        self.ok(self.publish(draft))
        self.mail.clear()
        result = self.ok(self.move_slot(slot["slot_id"], draft))
        self.assertEqual(result["session_id"], draft["session_id"])
        self.assertEqual([to for to, _, _ in self.mail], [STUDENT_MAIL])
        moved = self.my_slot()
        self.assertEqual((moved["slot_id"], moved["exam_date"], len(moved["documents"])),
                         (slot["slot_id"], str(self.today + timedelta(days=11)), 1))

    def test_a_slot_cannot_move_to_another_round(self):
        one, two, room = self.new_round(1), self.new_round(2), self.new_room()
        first = self.new_session(one, room)
        booked = self.new_slot(first)["slots"][0]
        second = self.new_session(two, room, days=11)
        self.assertRefused(self.move_slot(booked["slot_id"], second), "other_round")

    def test_cancelling_a_published_slot_keeps_the_files_for_the_next_one(self):  # (Q22)
        session = self.published()
        slot = self.my_slot()
        self.ok(self.upload(slot), 201)
        self.assertRefused(self.cancel_slot(slot["slot_id"]), "reason_required", 422)
        self.mail.clear()
        self.ok(self.cancel_slot(slot["slot_id"], "เลื่อน"))
        self.assertIsNone(self.my_slot())
        self.assertEqual([to for to, _, _ in self.mail], [STUDENT_MAIL])
        self.new_slot(session, start="15:00", end="15:30")
        self.assertEqual([row["file_name"] for row in self.my_slot()["documents"]], ["slides.pdf"])

    def test_files_are_not_lost_when_the_next_time_is_still_a_draft(self):
        round_, room = self.new_round(), self.new_room()
        live, draft = self.new_session(round_, room), self.new_session(round_, room, days=11)
        self.new_slot(live)
        self.ok(self.publish(live))
        slot = self.my_slot()
        self.ok(self.upload(slot), 201)
        self.ok(self.cancel_slot(slot["slot_id"], "เลื่อน"))
        tried = self.new_slot(draft)["slots"][0]
        self.ok(self.cancel_slot(tried["slot_id"]))  # a draft time is simply dropped
        self.new_slot(draft)
        self.ok(self.publish(draft))
        self.assertEqual([row["file_name"] for row in self.my_slot()["documents"]], ["slides.pdf"])

    def test_cancelling_a_draft_slot_removes_it(self):
        session = self.new_session()
        booked = self.new_slot(session)["slots"][0]
        self.assertEqual(self.ok(self.cancel_slot(booked["slot_id"]))["slots"], [])
        self.assertEqual(self.rows(ExamSlot), [])

    def test_a_cancelled_placement_frees_its_slots(self):
        round_, room = self.new_round(), self.new_room()
        live = self.new_session(round_, room)
        self.new_slot(live)
        self.ok(self.publish(live))
        with self.SessionLocal() as db:
            exam_service.cancel_open_slots(db, self.internship, "ยกเลิกที่ฝึก")
            db.commit()
        row = self.rows(ExamSlot)[0]
        self.assertEqual((row.status, row.cancel_reason), ("cancelled", "ยกเลิกที่ฝึก"))

    def test_a_cancelled_placement_drops_draft_slots(self):
        self.new_slot(self.new_session())
        with self.SessionLocal() as db:
            exam_service.cancel_open_slots(db, self.internship, "ยกเลิกที่ฝึก")
            db.commit()
        self.assertEqual(self.rows(ExamSlot), [])


    def test_changes_to_a_published_time_keep_the_old_one(self):  # (R12)
        session = self.published()
        slot_id = self.my_slot()["slot_id"]
        self.ok(self.edit(self.sessions()[0], start_time="12:00"))
        self.ok(self.move_slot(slot_id, session))
        details = {row.action_code: row.details for row in self.rows(AuditLog)}
        self.assertEqual(details["exam.session_update"]["old"]["start_time"], "13:00:00")
        self.assertEqual(details["exam.slot_update"]["old"]["start_time"], "13:00:00")

    def test_a_move_sees_a_cancel_that_landed_first(self):
        session = self.published()
        slot_id = self.my_slot()["slot_id"]
        real = exam_service._session

        def someone_cancels_first(db, session_id):
            with self.SessionLocal() as other:
                row = other.query(ExamSlot).one()
                row.status, row.cancel_reason = "cancelled", "เลื่อน"
                other.commit()
            return real(db, session_id)

        self.mail.clear()
        with patch.object(exam_service, "_session", someone_cancels_first):
            self.assertRefused(self.move_slot(slot_id, session), "slot_cancelled")
        self.assertEqual(self.mail, [])

    def test_a_move_is_refused_when_someone_moved_the_slot_first(self):
        round_, room = self.new_round(), self.new_room()
        live, other_live = self.new_session(round_, room), self.new_session(round_, room, days=11)
        self.new_slot(live)
        self.ok(self.publish(live))
        self.ok(self.publish(other_live))
        slot_id = self.my_slot()["slot_id"]
        real = exam_service._session

        def someone_moves_first(db, session_id):
            with self.SessionLocal() as other:
                other.query(ExamSlot).one().exam_session_id = UUID(other_live["session_id"])
                other.commit()
            return real(db, session_id)

        with patch.object(exam_service, "_session", someone_moves_first):
            self.assertRefused(self.move_slot(slot_id, live), "changed")

    def test_cancelling_a_placement_for_real_frees_its_slot(self):
        session = self.new_session()
        self.new_slot(session, self.internship2)
        self.ok(self.publish(session))
        placement = next(row for row in self.rows(Internship) if row.internship_id == self.internship2)
        self.add(StudentApplication(application_id=placement.application_id, student_id=2,
                                    position_id=placement.position_id, status="confirmed"))
        with self.SessionLocal() as db:
            application_service.cancel_placement(
                db, {"sub": str(STAFF), "user_id": str(STAFF), "role": "staff"},
                placement.application_id, "บริษัทถอนตัว")
        self.assertEqual([row.status for row in self.rows(ExamSlot)], ["cancelled"])


def flat(routes):
    """The app's routes in the order they are tried (included routers hold their own)."""
    for route in routes:
        inner = getattr(route, "original_router", None)
        if inner is None:
            yield route
        else:
            yield from flat(inner.routes)


class WiringTests(unittest.TestCase):
    def test_no_older_route_takes_an_exam_path(self):
        for route in router.router.routes:
            path = re.sub(r"\{[^}]+\}", "00000000-0000-0000-0000-000000000000", route.path)
            for method in route.methods:
                scope = {"type": "http", "method": method, "path": path, "root_path": "", "headers": []}
                first = next((found for found in flat(main_app.routes) if found.matches(scope)[0] == Match.FULL),
                             None)
                self.assertIs(getattr(first, "endpoint", None), route.endpoint, (method, route.path))


class DocumentTests(ExamTestCase):
    def test_student_hands_in_pdf_and_pptx(self):
        self.published()
        slot = self.my_slot()
        self.assertTrue(slot["can_upload"])
        self.ok(self.upload(slot), 201)
        self.ok(self.upload(slot, "deck.pptx", office_bytes("ppt/"), PPTX), 201)
        documents = self.my_slot()["documents"]
        self.assertEqual([row["file_name"] for row in documents], ["slides.pdf", "deck.pptx"])
        self.assertEqual(sorted(self.stored.values()), sorted(["application/pdf", PPTX]))

    def test_other_files_are_refused(self):
        self.published()
        slot = self.my_slot()
        for name, content, kind in (
            ("a.docx", office_bytes("word/"), "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
            ("a.pptx", office_bytes("word/"), PPTX),
            ("a.pdf", b"hello", "application/pdf"),
            ("a.pdf", b"%PDF-" + b"0" * (25 * 1024 * 1024), "application/pdf"),
        ):
            self.assertRefused(self.upload(slot, name, content, kind), "file", 422)
        self.assertEqual(self.stored, {})

    def test_five_files_at_most(self):  # (Q25)
        self.published()
        slot = self.my_slot()
        for number in range(5):
            self.ok(self.upload(slot, f"{number}.pdf"), 201)
        self.assertRefused(self.upload(slot, "6.pdf"), "too_many_files")

    def test_upload_closes_when_the_slot_starts(self):  # (Q3)
        session = self.new_session(days=-1)
        self.new_slot(session)
        self.ok(self.publish(session))
        slot = self.my_slot()
        self.assertFalse(slot["can_upload"])
        self.assertRefused(self.upload(slot), "upload_closed")

    def test_staff_may_close_uploads_days_before(self):  # (Q3)
        self.add(CwieSetting(academic_year_id=self.year, exam_document_deadline_days=30))
        self.published()
        slot = self.my_slot()
        self.assertFalse(slot["can_upload"])
        self.assertRefused(self.upload(slot), "upload_closed")

    def test_files_are_for_the_owner_the_committee_and_staff(self):  # (Q26)
        self.published(committee=self.members(ADVISOR2, STAFF))
        slot = self.my_slot()
        document = self.ok(self.upload(slot), 201)
        url = f"documents/{document['document_id']}"
        self.sign_in(ME, "student")
        self.assertIn("signed.example", self.ok(self.client.get(f"/students/me/exam/{url}"))["download_url"])
        self.sign_in(OTHER, "student")
        self.assertEqual(self.client.get(f"/students/me/exam/{url}").status_code, 404)
        self.assertEqual(self.client.delete(f"/students/me/exam/{url}").status_code, 404)
        self.sign_in(ADVISOR2, "advisor")
        self.ok(self.client.get(f"/exam/committee/{url}"))
        self.sign_in(ADVISOR, "advisor")  # the student's advisor, not on this committee
        self.assertEqual(self.client.get(f"/exam/committee/{url}").status_code, 404)
        self.staff()
        self.ok(self.client.get(f"/staffs/exam/{url}"))

    def test_student_removes_a_file_until_the_deadline(self):
        self.published()
        slot = self.my_slot()
        document = self.ok(self.upload(slot), 201)
        self.sign_in(ME, "student")
        response = self.client.delete(f"/students/me/exam/documents/{document['document_id']}")
        self.assertEqual(response.status_code, 204, response.text)
        self.assertEqual((self.rows(ExamDocument), len(self.deleted)), ([], 1))

    def test_no_upload_to_someone_elses_slot(self):
        self.published()
        slot = self.my_slot()
        self.assertEqual(self.upload(slot, code=OTHER).status_code, 404)


class ViewTests(ExamTestCase):
    def test_student_sees_every_round_and_their_own_slot(self):
        one, two, room = self.new_round(1), self.new_round(2), self.new_room()
        session = self.new_session(one, room)
        self.new_slot(session)
        self.ok(self.publish(session))
        rounds = self.mine()["rounds"]
        self.assertEqual([row["round_order"] for row in rounds], [1, 2])
        self.assertIsNone(rounds[1]["slot"])
        slot = rounds[0]["slot"]
        self.assertEqual((slot["start_time"], slot["room_code"], slot["is_online"]), ("13:00:00", "CIS-301", False))
        self.assertEqual([(row["name"], row["committee_role"]) for row in slot["committee"]],
                         [("มาลี ใจดี", "chair"), ("สมชาย ใจดี", "member")])
        self.assertIsNone(self.mine(OTHER)["rounds"][0]["slot"])

    def test_committee_sees_its_own_sessions(self):
        self.published(committee=self.members(ADVISOR2, STAFF))
        seen = self.sat(ADVISOR2)
        self.assertEqual((seen[0]["my_committee_role"], seen[0]["slots"][0]["student_code"]), ("chair", ME))
        self.assertEqual(self.sat(STAFF, "staff")[0]["my_committee_role"], "member")
        self.assertEqual(self.sat(ADVISOR), [])

    def test_advisor_sees_when_their_student_sits(self):  # (Q24)
        self.published(committee=self.members(ADVISOR2, STAFF))
        self.sign_in(ADVISOR, "advisor")
        rows = self.ok(self.client.get("/advisors/me/exams"))
        self.assertEqual((rows[0]["student_code"], rows[0]["start_time"], rows[0]["room_code"]),
                         (ME, "13:00:00", "CIS-301"))
        self.assertTrue({"documents", "meeting_url", "committee"}.isdisjoint(rows[0]))
        self.sign_in(ADVISOR2, "advisor")
        self.assertEqual(self.ok(self.client.get("/advisors/me/exams")), [])

    def test_staff_pick_from_advisors_and_staff(self):
        self.staff()
        people = self.ok(self.client.get("/staffs/exam/people"))
        self.assertEqual({row["user_id"] for row in people}, {str(STAFF), str(ADVISOR), str(ADVISOR2)})


if __name__ == "__main__":
    unittest.main()
