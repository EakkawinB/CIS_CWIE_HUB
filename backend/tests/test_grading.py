"""The grade arithmetic (R1, R13)."""

import unittest
from decimal import Decimal as D

from app.core.grading import exam_result, final_grade, letter_grade, part_pct, round_pct, total_score

# R1: the seeded thresholds. Anything below the lowest one is F.
THRESHOLDS = {"A": D(80), "B+": D(75), "B": D(70), "C+": D(65), "C": D(60), "D+": D(55), "D": D(50)}


class PartTests(unittest.TestCase):
    def test_a_part_is_points_over_possible_points(self):
        self.assertEqual(part_pct([(D(8), D(10)), (D(27), D(30))]), D("87.5"))

    def test_a_part_with_no_criteria_has_no_value(self):
        self.assertIsNone(part_pct([]))


class TotalTests(unittest.TestCase):
    def test_mentor_and_advisor_are_weighted(self):
        self.assertEqual(total_score(D("87.5"), D(70), D(70), D(30)), D("82.25"))

    def test_rounding_is_half_up_and_happens_once(self):
        self.assertEqual(total_score(D("74.995"), D("74.995"), D(70), D(30)), D("75.00"))
        # Rounding each part first would give 74.99 here.
        self.assertEqual(total_score(D("75.00"), D("74.984"), D(70), D(30)), D("75.00"))
        self.assertEqual(total_score(D("74.985"), D("74.985"), D(70), D(30)), D("74.99"))  # not half-even


class LetterTests(unittest.TestCase):
    def test_each_boundary_belongs_to_the_higher_grade(self):
        for score, grade in (("80", "A"), ("79.99", "B+"), ("75", "B+"), ("70", "B"), ("65", "C+"),
                             ("60", "C"), ("55", "D+"), ("50", "D"), ("49.99", "F"), ("0", "F")):
            self.assertEqual(letter_grade(D(score), THRESHOLDS), grade, score)


class ExamGateTests(unittest.TestCase):
    def test_a_round_is_the_mean_of_its_members(self):  # (Q43)
        self.assertEqual(round_pct([D("66.66"), D("66.67")]), D("66.67"))

    def test_each_round_fails_at_the_first_round_below_the_mark(self):
        self.assertEqual(exam_result("each_round", D(50), [D("49.99"), None]), "failed")
        self.assertEqual(exam_result("each_round", D(50), [D(50), None]), "pending")
        self.assertEqual(exam_result("each_round", D(50), [D(50), D(60)]), "passed")

    def test_average_of_rounds_waits_for_every_round(self):  # (Q44)
        self.assertEqual(exam_result("average_of_rounds", D(50), [D(30), None]), "pending")
        self.assertEqual(exam_result("average_of_rounds", D(50), [D(30), D(70)]), "passed")
        self.assertEqual(exam_result("average_of_rounds", D(50), [D(30), D("69.98")]), "failed")

    def test_final_round_only_looks_at_the_last_round(self):
        self.assertEqual(exam_result("final_round_only", D(50), [D(10), D(50)]), "passed")
        self.assertEqual(exam_result("final_round_only", D(50), [None, D(40)]), "failed")
        self.assertEqual(exam_result("final_round_only", D(50), [D(90), None]), "pending")

    def test_nothing_is_decided_without_rounds_or_a_rule(self):  # (Q1, Q2)
        self.assertEqual(exam_result("each_round", D(50), []), "pending")
        self.assertEqual(exam_result(None, D(50), [D(90)]), "pending")
        self.assertEqual(exam_result("each_round", None, [D(90)]), "pending")


class FinalGradeTests(unittest.TestCase):
    def test_failing_the_exam_is_f_whatever_the_scores(self):
        self.assertEqual(final_grade("failed", D(95), THRESHOLDS), "F")
        self.assertEqual(final_grade("failed", None, THRESHOLDS), "F")  # (Q11)

    def test_a_grade_needs_the_exam_and_a_total(self):
        self.assertEqual(final_grade("passed", D(95), THRESHOLDS), "A")
        self.assertIsNone(final_grade("pending", D(95), THRESHOLDS))
        self.assertIsNone(final_grade("passed", None, THRESHOLDS))


if __name__ == "__main__":
    unittest.main()
