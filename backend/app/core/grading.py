"""The grade arithmetic (R1, R13), with no database behind it.

Weights, pass mark, pass rule and grade thresholds all come from the caller
(``grading_schemes`` / ``grade_thresholds``). Rounding is half-up to 2 decimals,
once on the total. Rules tagged (Qn) are provisional until Night answers
question n of the module 8 plan.
"""

from decimal import ROUND_HALF_UP, Decimal
from typing import Iterable, Mapping

FAIL_GRADE = "F"


def _two_places(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def part_pct(scores: Iterable[tuple[Decimal, Decimal]]) -> Decimal | None:
    """One rubric out of 100: points over possible points, not yet rounded."""
    pairs = list(scores)
    possible = sum(maximum for _, maximum in pairs)
    if not possible:
        return None
    return sum(score for score, _ in pairs) * 100 / possible


def total_score(mentor_pct: Decimal, advisor_pct: Decimal, mentor_weight: Decimal,
                advisor_weight: Decimal) -> Decimal:
    """The weights add up to 100."""
    return _two_places((mentor_pct * mentor_weight + advisor_pct * advisor_weight) / 100)


def letter_grade(total: Decimal, thresholds: Mapping[str, Decimal]) -> str:
    for grade, minimum in sorted(thresholds.items(), key=lambda item: item[1], reverse=True):
        if total >= minimum:
            return grade
    return FAIL_GRADE


def round_pct(member_pcts: Iterable[Decimal]) -> Decimal:
    """(Q43) one exam round: the mean of what each committee member gave."""
    values = list(member_pcts)
    return _two_places(sum(values) / len(values))


def exam_result(rule: str | None, pass_mark: Decimal | None, rounds: list[Decimal | None]) -> str:
    """'passed', 'failed' or 'pending'. ``rounds`` is in round order; None = not fully scored."""
    # (Q1, Q2) no mark or rule set: nothing can be decided.
    if rule is None or pass_mark is None or not rounds:
        return "pending"
    if rule == "each_round":
        if any(value is not None and value < pass_mark for value in rounds):
            return "failed"
        if None in rounds:
            return "pending"
        return "passed"
    if rule == "average_of_rounds":
        if None in rounds:  # (Q44)
            return "pending"
        deciding = round_pct(rounds)
    elif rule == "final_round_only":
        deciding = rounds[-1]
        if deciding is None:
            return "pending"
    else:
        raise ValueError(f"unknown pass rule: {rule}")
    return "passed" if deciding >= pass_mark else "failed"


def final_grade(exam: str, total: Decimal | None, thresholds: Mapping[str, Decimal]) -> str | None:
    """The exam is a pass gate (R1); None while there is nothing to announce."""
    if exam == "failed":  # (Q11) even before mentor and advisor have scored
        return FAIL_GRADE
    if exam != "passed" or total is None:
        return None
    return letter_grade(total, thresholds)
