"""Module 8b: grading scheme, rubrics, evaluation window and scoring (R1, R12).

Rules marked (Qn) are provisional: question n of the module 8 plan is still open.
Offline, on the same fixtures as the exam tests.
"""

import unittest
from datetime import timedelta
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient

from tests.test_exams import ExamTestCase
from tests.test_weeks import ADVISOR, STAFF

from app.core.dependencies import get_current_user
from app.database import get_db
from app.routers import exam as exam_router
from app.routers import grading as grading_router

eval_app = FastAPI()
eval_app.include_router(exam_router.router)
eval_app.include_router(grading_router.router)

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


if __name__ == "__main__":
    unittest.main()
