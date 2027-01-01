"""Module 8b: grading scheme, rubrics, evaluation window and scoring (R1, R12).

Rules marked (Qn) are provisional: question n of the module 8 plan is still open.
Offline, on the same fixtures as the exam tests.
"""

import re
import unittest
from datetime import datetime, time, timedelta
from unittest.mock import patch
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from starlette.routing import Match

from tests.test_exams import ExamTestCase, flat
from tests.test_weeks import ADVISOR, ADVISOR2, ME, MENTOR, MENTOR2, OTHER, STAFF

from app.core.dependencies import get_current_user
from app.core.round_phase import BANGKOK
from app.database import get_db
from app.main import app as main_app
from app.models.academic_year import AcademicYear
from app.models.audit_log import AuditLog
from app.models.final_evaluation import AdvisorFinalEvaluation, MentorFinalEvaluation
from app.models.internship import Internship
from app.models.mentor_assignment import MentorAssignment
from app.models.staff import Staff
from app.routers import evaluation as evaluation_router
from app.routers import exam as exam_router
from app.routers import grading as grading_router
from app.services import evaluation_service

eval_app = FastAPI()
eval_app.include_router(exam_router.router)
eval_app.include_router(grading_router.router)
eval_app.include_router(evaluation_router.router)

THRESHOLDS = {"A": 80, "B+": 75, "B": 70, "C+": 65, "C": 60, "D+": 55, "D": 50}


class EvaluationTestCase(ExamTestCase):
    def setUp(self):
        super().setUp()
        eval_app.dependency_overrides[get_db] = self._db
        self.addCleanup(eval_app.dependency_overrides.clear)
        self.client = TestClient(eval_app)

    def sign_in(self, subject, role):
        eval_app.dependency_overrides[get_current_user] = lambda: {
            "sub": str(subject), "role": role, "user_id": str(subject)}

    def scheme(self, **changes):
        self.staff()
        body = {"mentor_weight": 70, "advisor_weight": 30, "exam_pass_mark": None, "exam_pass_rule": None,
                "thresholds": THRESHOLDS, **changes}
        return self.client.put("/staffs/grading-scheme", json=body)

    def criterion(self, kind="mentor", name="คุณภาพงาน", max_score=20, round_=None, **extra):
        self.staff()
        return self.client.post("/staffs/evaluation-criteria", json={
            "evaluation_type": kind, "round_id": round_ and round_["round_id"], "name": name,
            "max_score": max_score, **extra})

    def new_criterion(self, kind="mentor", name="คุณภาพงาน", max_score=20, round_=None, **extra):
        return self.ok(self.criterion(kind, name, max_score, round_, **extra), 201)

    def criteria(self):
        self.staff()
        return self.ok(self.client.get("/staffs/evaluation-criteria"))

    def window(self, opens_in=-1, closes_in=5):
        self.staff()
        day = lambda offset: None if offset is None else str(self.today + timedelta(days=offset))
        return self.client.put("/staffs/evaluation-window", json={"opens_on": day(opens_in), "closes_on": day(closes_in)})


class SchemeTests(EvaluationTestCase):
    def test_nothing_is_assumed_before_staff_save(self):
        self.staff()
        empty = self.ok(self.client.get("/staffs/grading-scheme"))
        self.assertEqual((empty["year_be"], empty["mentor_weight"], empty["exam_pass_mark"], empty["thresholds"]),
                         (2569, None, None, {}))

    def test_staff_save_and_change_the_scheme(self):  # (Q1, Q2, Q28, Q29)
        self.ok(self.scheme())
        saved = self.ok(self.scheme(mentor_weight=60, advisor_weight=40, exam_pass_mark=62.5,
                                    exam_pass_rule="each_round", thresholds={**THRESHOLDS, "A": 85}))
        self.staff()
        self.assertEqual(self.ok(self.client.get("/staffs/grading-scheme")), saved)
        self.assertEqual((saved["mentor_weight"], saved["exam_pass_mark"], saved["exam_pass_rule"],
                          saved["thresholds"]["A"], saved["thresholds"]["D"]), (60, 62.5, "each_round", 85, 50))
        self.assertIn("grading.scheme_update", self.actions())

    def test_a_scheme_that_cannot_grade_is_refused(self):
        for bad in (
            {"mentor_weight": 70, "advisor_weight": 40},
            {"exam_pass_mark": 101},
            {"exam_pass_rule": "best_of"},
            {"thresholds": {**THRESHOLDS, "B": 76}},        # B above B+
            {"thresholds": {**THRESHOLDS, "B": 75}},        # two grades at one score
            {"thresholds": {**THRESHOLDS, "D": 0}},         # nothing left for F
            {"thresholds": {k: v for k, v in THRESHOLDS.items() if k != "C"}},
            {"thresholds": {**THRESHOLDS, "F": 0}},
            {"mentor_weight": 33.333, "advisor_weight": 66.667},
        ):
            self.assertEqual(self.scheme(**bad).status_code, 422, bad)

    def test_only_staff_set_grading(self):
        self.sign_in(ADVISOR, "advisor")
        for path in ("/staffs/grading-scheme", "/staffs/evaluation-criteria", "/staffs/evaluation-window"):
            self.assertEqual(self.client.get(path).status_code, 403, path)


class CriteriaTests(EvaluationTestCase):
    def test_staff_build_one_rubric_per_evaluator(self):  # (Q5, Q27)
        round_ = self.new_round()
        self.new_criterion(name="ความรับผิดชอบ", sort_order=2)
        self.new_criterion(name="คุณภาพงาน", sort_order=1)
        self.new_criterion("advisor")
        self.new_criterion("committee", "การนำเสนอ", 40, round_)
        rows = self.criteria()
        self.assertEqual([row["name"] for row in rows if row["evaluation_type"] == "mentor"],
                         ["คุณภาพงาน", "ความรับผิดชอบ"])
        self.assertEqual([(row["round_id"], row["max_score"], row["locked"])
                          for row in rows if row["evaluation_type"] == "committee"],
                         [(round_["round_id"], 40, False)])

    def test_a_round_belongs_to_committee_criteria_only(self):
        round_ = self.new_round()
        self.assertEqual(self.criterion("committee").status_code, 422)
        self.assertEqual(self.criterion("mentor", round_=round_).status_code, 422)
        self.assertEqual(self.criterion(max_score=0).status_code, 422)
        self.assertEqual(self.criterion(name="  ").status_code, 422)

    def test_names_are_unique_inside_a_rubric(self):
        first, second = self.new_round(1), self.new_round(2)
        self.new_criterion("committee", "Report", 30, first)
        self.new_criterion("committee", "Report", 30, second)
        self.new_criterion("mentor", "Report")
        self.assertRefused(self.criterion("committee", "report", 10, first), "name_taken")
        self.assertRefused(self.criterion("mentor", "REPORT"), "name_taken")

    def test_staff_change_and_remove_a_criterion(self):
        row = self.new_criterion()
        self.staff()
        changed = self.ok(self.client.put(f"/staffs/evaluation-criteria/{row['criterion_id']}",
                                          json={"name": "ผลงาน", "max_score": 25, "sort_order": 3}))
        self.assertEqual((changed["name"], changed["max_score"]), ("ผลงาน", 25))
        self.assertEqual(self.client.delete(f"/staffs/evaluation-criteria/{row['criterion_id']}").status_code, 204)
        self.assertEqual(self.criteria(), [])
        self.assertEqual(self.client.delete(f"/staffs/evaluation-criteria/{uuid4()}").status_code, 404)

    def test_a_round_with_criteria_cannot_be_deleted(self):
        round_ = self.new_round()
        self.new_criterion("committee", "Report", 30, round_)
        self.assertRefused(self.client.delete(f"/staffs/exam/rounds/{round_['round_id']}"), "round_in_use")


class WindowTests(EvaluationTestCase):
    def test_the_window_is_whole_days_and_unset_means_closed(self):  # (Q34)
        self.staff()
        unset = self.ok(self.client.get("/staffs/evaluation-window"))
        self.assertEqual((unset["opens_on"], unset["is_open"]), (None, False))
        today_only = self.ok(self.window(0, 0))
        self.assertEqual((today_only["opens_on"], today_only["closes_on"], today_only["is_open"]),
                         (str(self.today), str(self.today), True))
        self.assertFalse(self.ok(self.window(1, 5))["is_open"])
        self.assertFalse(self.ok(self.window(-5, -1))["is_open"])
        self.assertEqual(self.ok(self.window(None, None))["closes_on"], None)
        self.assertIn("cwie_settings.evaluation_window", self.actions())

    def test_a_half_or_backwards_window_is_refused(self):
        self.assertRefused(self.window(0, None), "both_dates", 422)
        self.assertRefused(self.window(3, 1), "date_order", 422)


class ScoringTestCase(EvaluationTestCase):
    def setUp(self):
        super().setUp()
        self.quality = self.new_criterion("mentor", "คุณภาพงาน", 20, sort_order=1)
        self.duty = self.new_criterion("mentor", "ความรับผิดชอบ", 30, sort_order=2)
        self.report = self.new_criterion("advisor", "รายงาน", 40)
        self.ok(self.window())

    def scores(self, *pairs):
        return [{"criterion_id": criterion["criterion_id"], "score": score} for criterion, score in pairs]

    def send(self, who, *pairs, comment="ทำงานดี", submit=False, internship=None):
        subject, role = {"mentor": (MENTOR, "mentor"), "mentor2": (MENTOR2, "mentor"),
                         "advisor": (ADVISOR, "advisor"), "advisor2": (ADVISOR2, "advisor")}[who]
        self.sign_in(subject, role)
        return self.client.put(
            f"/{role}s/me/final-evaluations/{internship or self.internship}",
            json={"scores": self.scores(*pairs), "comment": comment, "submit": submit})

    def form(self, who="mentor", internship=None):
        subject, role = {"mentor": (MENTOR, "mentor"), "mentor2": (MENTOR2, "mentor"),
                         "advisor": (ADVISOR, "advisor"), "advisor2": (ADVISOR2, "advisor")}[who]
        self.sign_in(subject, role)
        return self.client.get(f"/{role}s/me/final-evaluations/{internship or self.internship}")

    def cancel_placement_row(self):
        """The fields a real cancellation fills (the database refuses a half-cancelled row)."""
        with self.SessionLocal() as db:
            row = db.get(Internship, self.internship)
            row.status, row.cancel_reason = "cancelled", "บริษัทถอนตัว"
            row.closed_at, row.closed_by_staff_id = datetime.now(BANGKOK), self.rows(Staff)[0].staff_id
            db.commit()

    def roll_over(self):
        """The department starts the next year: everything in 2569 is now history."""
        now = datetime.now(BANGKOK)
        with self.SessionLocal() as db:
            db.query(AcademicYear).update({AcademicYear.is_current: False})
            db.commit()
        self.add(AcademicYear(year_id=uuid4(), year_be=2570, year_ce=2027, semester=1, is_current=True,
                              created_at=now, updated_at=now))

    def audits(self, code):
        return [row.details for row in sorted(self.rows(AuditLog), key=lambda row: row.created_at)
                if row.action_code == code]

    def submit_mentor(self):
        return self.ok(self.send("mentor", (self.quality, 18), (self.duty, 24), submit=True))

    def overview(self, code=ME):
        self.staff()
        rows = self.ok(self.client.get("/staffs/evaluations"))
        return next(row for row in rows if row["student_code"] == code)

    def reopen(self, kind, evaluation_id, reason="กรอกผิด"):
        self.staff()
        return self.client.post(f"/staffs/evaluations/{kind}/{evaluation_id}/reopen", json={"reason": reason})


class FinalEvaluationTests(ScoringTestCase):
    def test_a_mentor_saves_a_draft_then_submits_it(self):  # (Q6, Q32, Q33)
        blank = self.ok(self.form())
        self.assertEqual((blank["status"], blank["percent"], blank["can_edit"]), (None, None, True))
        self.assertEqual([(row["name"], row["max_score"], row["score"]) for row in blank["criteria"]],
                         [("คุณภาพงาน", 20, None), ("ความรับผิดชอบ", 30, None)])

        draft = self.ok(self.send("mentor", (self.quality, 18), comment=None))
        self.assertEqual((draft["status"], draft["percent"]), ("draft", None))
        self.assertRefused(self.send("mentor", (self.quality, 18), submit=True), "incomplete", 422)
        self.assertRefused(self.send("mentor", (self.quality, 18), (self.duty, 24), comment="  ", submit=True),
                           "comment_required", 422)

        done = self.submit_mentor()
        self.assertEqual((done["status"], done["percent"], done["can_edit"], done["comment"]),
                         ("submitted", 84, False, "ทำงานดี"))
        self.assertRefused(self.send("mentor", (self.quality, 1), (self.duty, 1)), "already_submitted")
        self.assertIn("evaluation.submit", self.actions())

    def test_scores_stay_inside_the_rubric(self):
        self.assertRefused(self.send("mentor", (self.quality, 20.5)), "score_range", 422)
        self.assertEqual(self.send("mentor", (self.quality, -1)).status_code, 422)
        self.assertEqual(self.send("mentor", (self.quality, 1.234)).status_code, 422)
        self.assertRefused(self.send("mentor", (self.report, 10)), "unknown_criterion", 422)
        self.assertEqual(self.send("mentor", (self.quality, 1), (self.quality, 2)).status_code, 422)

    def test_nothing_is_saved_outside_the_window(self):  # (Q34)
        self.ok(self.window(None, None))
        self.assertFalse(self.ok(self.form())["can_edit"])
        self.assertRefused(self.send("mentor", (self.quality, 10)), "window_closed")
        self.ok(self.window(-9, -2))
        self.assertRefused(self.send("advisor", (self.report, 10)), "window_closed")

    def test_an_empty_rubric_cannot_be_submitted(self):
        self.staff()
        self.client.delete(f"/staffs/evaluation-criteria/{self.report['criterion_id']}")
        self.assertRefused(self.send("advisor", submit=True), "rubric_empty")

    def test_each_evaluator_reaches_only_their_own_students(self):
        self.assertEqual(self.form("mentor2").status_code, 404)
        self.assertEqual(self.form("advisor2").status_code, 404)
        self.assertEqual(self.form("mentor", self.internship2).status_code, 404)
        self.assertEqual(self.send("advisor", (self.report, 1), internship=self.internship2).status_code, 404)
        self.sign_in(MENTOR, "mentor")
        self.assertEqual(self.client.get("/advisors/me/final-evaluations").status_code, 403)
        listed = self.ok(self.client.get("/mentors/me/final-evaluations"))
        self.assertEqual([(row["student_code"], row["status"]) for row in listed["students"]], [(ME, None)])
        self.assertTrue(listed["window"]["is_open"])

    def test_mentor_and_advisor_never_see_each_other(self):  # (R12)
        self.submit_mentor()
        form = self.ok(self.form("advisor"))
        self.assertEqual([row["name"] for row in form["criteria"]], ["รายงาน"])
        self.assertEqual((form["status"], form["comment"], form["percent"]), (None, None, None))
        self.assertNotIn("ทำงานดี", str(form))
        self.ok(self.send("advisor", (self.report, 30), comment="ลับของอาจารย์", submit=True))
        self.assertNotIn("ลับของอาจารย์", str(self.ok(self.form())))

    def test_a_replacement_mentor_starts_blank(self):  # (Q37)
        self.submit_mentor()
        with self.SessionLocal() as db:
            old = db.query(MentorAssignment).filter(MentorAssignment.internship_id == self.internship).one()
            old.status, old.ended_at, old.end_reason = "ended", datetime.now(BANGKOK), "ย้ายงาน"
            old.ended_by_staff_id = self.rows(Staff)[0].staff_id
            db.commit()
        self.add(MentorAssignment(assignment_id=uuid4(), internship_id=self.internship, mentor_id=self.mentor2_id))
        self.assertEqual(self.form().status_code, 404)
        self.assertEqual(self.ok(self.form("mentor2"))["status"], None)
        self.assertEqual(self.overview()["mentor"]["status"], None)
        with self.SessionLocal() as db:
            placement = db.get(Internship, self.internship)
            self.assertEqual(evaluation_service.counting(db, placement), (None, None))

    def test_a_cancelled_placement_is_not_evaluated(self):
        self.cancel_placement_row()
        self.assertEqual(self.form("advisor").status_code, 404)
        self.assertEqual(self.send("mentor", (self.quality, 1)).status_code, 404)

    def test_staff_see_both_and_may_reopen(self):  # (Q35)
        self.submit_mentor()
        self.ok(self.send("advisor", (self.report, 30)))
        row = self.overview()
        self.assertEqual((row["mentor"]["status"], row["mentor"]["percent"], row["advisor"]["status"],
                          row["advisor"]["percent"]), ("submitted", 84, "draft", None))
        with self.SessionLocal() as db:
            mentor, advisor = evaluation_service.counting(db, db.get(Internship, self.internship))
            self.assertEqual((mentor.status, advisor.status), ("submitted", "draft"))

        self.assertRefused(self.reopen("advisor", row["advisor"]["evaluation_id"]), "not_submitted")
        self.assertRefused(self.reopen("mentor", row["mentor"]["evaluation_id"], "  "), "reason_required", 422)
        self.assertEqual(self.reopen("mentor", uuid4()).status_code, 404)
        self.ok(self.window(-9, -2))
        self.ok(self.reopen("mentor", row["mentor"]["evaluation_id"]))
        self.assertIn("evaluation.reopen", self.actions())
        form = self.ok(self.form())
        self.assertEqual((form["status"], form["can_edit"]), ("draft", True))
        self.ok(self.send("mentor", (self.quality, 20), (self.duty, 30), submit=True))
        self.assertEqual(self.overview()["mentor"]["percent"], 100)
        self.assertFalse(self.ok(self.form())["can_edit"])

    def test_a_past_year_is_read_only(self):  # (R12)
        self.submit_mentor()
        evaluation_id = self.overview()["mentor"]["evaluation_id"]
        self.ok(self.send("advisor", (self.report, 10)))
        self.ok(self.reopen("mentor", evaluation_id))
        self.roll_over()
        for who in ("mentor", "advisor"):  # a reopened draft and an open window do not help
            self.assertFalse(self.ok(self.form(who))["can_edit"], who)
        self.assertRefused(self.send("mentor", (self.quality, 1)), "year_closed")
        self.assertRefused(self.send("advisor", (self.report, 1)), "year_closed")
        self.assertRefused(self.reopen("mentor", evaluation_id), "year_closed")

    def test_every_submitted_version_stays_in_the_audit_log(self):  # (R12, R17)
        self.submit_mentor()
        self.ok(self.reopen("mentor", self.overview()["mentor"]["evaluation_id"]))
        self.ok(self.send("mentor", (self.quality, 10), (self.duty, 15), comment="แก้แล้ว", submit=True))
        first, second = self.audits("evaluation.submit")
        self.assertEqual(([row["score"] for row in first["criteria"]], first["comment"]), ([18, 24], "ทำงานดี"))
        self.assertEqual(([row["score"] for row in second["criteria"]], second["comment"]), ([10, 15], "แก้แล้ว"))

    def test_rubric_changes_keep_what_was_there(self):  # (R17)
        path = f"/staffs/evaluation-criteria/{self.quality['criterion_id']}"
        self.staff()
        self.ok(self.client.put(path, json={"name": "ผลงาน", "max_score": 25, "sort_order": 1}))
        changed, = self.audits("grading.criterion_update")
        self.assertEqual((changed["old"]["name"], changed["old"]["max_score"], changed["new"]["max_score"]),
                         ("คุณภาพงาน", 20, 25))
        self.client.delete(path)
        removed, = self.audits("grading.criterion_delete")
        self.assertEqual((removed["old"]["name"], removed["old"]["max_score"]), ("ผลงาน", 25))

    def test_admin_reaches_no_staff_page(self):  # (R6, R14)
        self.submit_mentor()
        evaluation_id = self.overview()["mentor"]["evaluation_id"]
        self.sign_in(STAFF, "admin")
        for method, path, body in (
            ("get", "/staffs/evaluations", None),
            ("post", f"/staffs/evaluations/mentor/{evaluation_id}/reopen", {"reason": "x"}),
            ("get", "/staffs/grading-scheme", None),
            ("put", "/staffs/grading-scheme", {}),
            ("get", "/staffs/evaluation-criteria", None),
            ("post", "/staffs/evaluation-criteria", {}),
            ("get", "/staffs/evaluation-window", None),
            ("put", "/staffs/evaluation-window", {"opens_on": None, "closes_on": None}),
            ("post", "/staffs/exam/rooms", {"room_code": "x", "capacity": 1}),
        ):
            response = self.client.request(method.upper(), path, json=body)
            self.assertEqual(response.status_code, 403, (method, path))

    def test_scores_lock_their_rubric(self):  # (Q30)
        self.ok(self.send("mentor", (self.quality, 18)))
        self.assertRefused(self.criterion("mentor", "ใหม่"), "rubric_locked")
        path = f"/staffs/evaluation-criteria/{self.quality['criterion_id']}"
        self.assertRefused(self.client.delete(path), "rubric_locked")
        self.assertRefused(self.client.put(path, json={"name": "คุณภาพ", "max_score": 25}), "rubric_locked")
        self.assertRefused(self.client.delete(f"/staffs/evaluation-criteria/{self.duty['criterion_id']}"),
                           "rubric_locked")
        renamed = self.ok(self.client.put(path, json={"name": "คุณภาพ", "max_score": 20, "sort_order": 5}))
        self.assertTrue(renamed["locked"])
        self.assertEqual({row["evaluation_type"]: row["locked"] for row in self.criteria()},
                         {"mentor": True, "advisor": False})
        self.new_criterion("advisor", "อีกหัวข้อ")  # the other rubric is still open


class CommitteeScoreTests(ScoringTestCase):
    def setUp(self):
        super().setUp()
        self.round1, self.room1 = self.new_round(1), self.new_room()
        self.talk = self.new_criterion("committee", "นำเสนอ", 10, self.round1)
        self.answer = self.new_criterion("committee", "ตอบคำถาม", 10, self.round1)
        self.session1 = self.new_session(self.round1, self.room1)
        self.new_slot(self.session1)
        self.session1 = self.ok(self.publish(self.session1))
        self.slot_id = self.session1["slots"][0]["slot_id"]
        self.at(13, 0)

    def at(self, hour, minute):
        """Pretend it is this time on the exam day."""
        moment = datetime.combine(self.day, time(hour, minute), BANGKOK)
        patcher = patch.object(evaluation_service, "_now", lambda: moment)
        patcher.start()
        self.addCleanup(patcher.stop)

    def as_member(self, user):
        self.sign_in(user, "advisor" if user in (ADVISOR, ADVISOR2) else "staff")

    def score(self, user, talk=None, answer=None, submit=True, slot_id=None):
        self.as_member(user)
        pairs = [(criterion, value) for criterion, value in ((self.talk, talk), (self.answer, answer))
                 if value is not None]
        return self.client.put(f"/exam/committee/slots/{slot_id or self.slot_id}/score",
                               json={"scores": self.scores(*pairs), "submit": submit})

    def sheet(self, user, slot_id=None):
        self.as_member(user)
        return self.client.get(f"/exam/committee/slots/{slot_id or self.slot_id}/score")

    def test_scoring_opens_when_the_slot_starts(self):  # (Q38)
        self.at(12, 59)
        self.assertFalse(self.ok(self.sheet(ADVISOR))["can_score"])
        self.assertRefused(self.score(ADVISOR, 8, 9), "not_started")
        self.at(13, 0)
        done = self.ok(self.score(ADVISOR, 8, 9))
        self.assertEqual((done["status"], done["percent"], done["can_score"]), ("submitted", 85, False))
        self.assertRefused(self.score(ADVISOR, 1, 1), "already_submitted")

    def test_only_the_committee_of_that_session_scores(self):
        self.assertEqual(self.sheet(STAFF).status_code, 404)
        self.assertEqual(self.score(STAFF, 1, 1).status_code, 404)
        self.assertEqual(self.sheet(ADVISOR, uuid4()).status_code, 404)
        self.assertRefused(self.score(ADVISOR, 8, submit=True), "incomplete", 422)

    def test_members_never_see_each_other_and_the_chair_waits_for_all(self):  # (R12, Q43)
        self.ok(self.score(ADVISOR, 8, 9))
        member = self.ok(self.sheet(ADVISOR2))
        self.assertEqual(([row["score"] for row in member["criteria"]], member["status"], member["round_result"]),
                         ([None, None], None, None))
        self.assertIsNone(self.ok(self.sheet(ADVISOR))["round_result"])
        self.ok(self.score(ADVISOR2, 6, submit=False))
        self.assertIsNone(self.ok(self.sheet(ADVISOR))["round_result"])
        self.assertIsNone(self.overview()["rounds"][0]["percent"])
        self.ok(self.score(ADVISOR2, 6, 6))
        self.assertEqual(self.ok(self.sheet(ADVISOR))["round_result"], 72.5)
        self.assertIsNone(self.ok(self.sheet(ADVISOR2))["round_result"])
        shown = self.overview()["rounds"][0]
        self.assertEqual((shown["percent"], [(row["committee_role"], row["percent"]) for row in shown["members"]]),
                         (72.5, [("chair", 85), ("member", 60)]))

    def test_a_removed_member_no_longer_counts(self):  # (Q42, R13)
        self.ok(self.score(ADVISOR, 8, 9))
        self.ok(self.score(ADVISOR2, 2, 2))
        self.ok(self.committee(self.session1, self.members(ADVISOR, STAFF), "ติดภารกิจ"))
        self.assertIsNone(self.overview()["rounds"][0]["percent"])
        self.assertEqual(self.sheet(ADVISOR2).status_code, 404)
        self.ok(self.score(STAFF, 7, 8))
        self.assertEqual(self.overview()["rounds"][0]["percent"], 80)

    def test_a_scored_time_can_no_longer_move(self):  # (Q21)
        self.ok(self.score(ADVISOR, 8, submit=False))
        session = self.sessions()[0]
        self.assertRefused(self.edit(session, start_time="12:00"), "scored")
        self.assertRefused(self.move_slot(self.slot_id, session), "scored")
        self.assertRefused(self.cancel_slot(self.slot_id, "เลื่อน"), "scored")
        self.assertRefused(self.cancel_session(session, "เลื่อน"), "scored")
        self.new_slot(session, self.internship2, "14:00", "14:30")  # others can still be booked

    def test_scores_lock_their_rounds_rubric_only(self):  # (Q30)
        round2 = self.new_round(2)
        self.ok(self.score(ADVISOR, 8, submit=False))
        self.assertRefused(self.criterion("committee", "อีกหัวข้อ", 5, self.round1), "rubric_locked")
        self.new_criterion("committee", "อีกหัวข้อ", 5, round2)

    def test_a_past_years_slot_cannot_be_scored(self):  # (R12)
        self.roll_over()
        self.assertFalse(self.ok(self.sheet(ADVISOR))["can_score"])
        self.assertRefused(self.score(ADVISOR, 8, 9), "year_closed")

    def test_staff_reopen_a_committee_score(self):
        self.ok(self.score(ADVISOR, 8, 9))
        member = self.overview()["rounds"][0]["members"][0]
        self.ok(self.reopen("committee", member["evaluation_id"]))
        self.assertEqual(self.ok(self.sheet(ADVISOR))["status"], "draft")
        self.assertEqual(self.ok(self.score(ADVISOR, 10, 10))["percent"], 100)


class EvaluationWiringTests(unittest.TestCase):
    def test_no_older_route_takes_these_paths(self):
        for route in (*grading_router.router.routes, *evaluation_router.router.routes):
            path = re.sub(r"\{[^}]+\}", "00000000-0000-0000-0000-000000000000", route.path)
            if "{kind}" in route.path:
                path = path.replace("00000000-0000-0000-0000-000000000000", "mentor", 1)
            for method in route.methods:
                scope = {"type": "http", "method": method, "path": path, "root_path": "", "headers": []}
                first = next((found for found in flat(main_app.routes) if found.matches(scope)[0] == Match.FULL),
                             None)
                self.assertIs(getattr(first, "endpoint", None), route.endpoint, (method, route.path))


if __name__ == "__main__":
    unittest.main()
