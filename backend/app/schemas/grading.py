"""Grading settings: what staff type in and what they read back (R1)."""

from datetime import date
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

# (Q29) the eight grades are fixed; anything below D is F, so F has no threshold.
GRADES = ("A", "B+", "B", "C+", "C", "D+", "D")

Percent = Annotated[Decimal, Field(ge=0, le=100, decimal_places=2)]
PassRule = Literal["each_round", "average_of_rounds", "final_round_only"]
Evaluator = Literal["mentor", "advisor", "committee"]


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class SchemeInput(_Strict):
    mentor_weight: Percent
    advisor_weight: Percent
    exam_pass_mark: Percent | None
    exam_pass_rule: PassRule | None
    thresholds: dict[str, Percent]

    @model_validator(mode="after")
    def can_grade(self):
        if self.mentor_weight + self.advisor_weight != 100:
            raise ValueError("weights must add up to 100")
        if set(self.thresholds) != set(GRADES):
            raise ValueError(f"thresholds must be exactly {', '.join(GRADES)}")
        minimums = [self.thresholds[grade] for grade in GRADES]
        if any(higher <= lower for higher, lower in zip(minimums, minimums[1:])) or minimums[-1] <= 0:
            raise ValueError("thresholds must go down from A to D and stay above 0")
        return self


class Scheme(BaseModel):
    year_be: int
    mentor_weight: float | None = None
    advisor_weight: float | None = None
    exam_pass_mark: float | None = None
    exam_pass_rule: PassRule | None = None
    thresholds: dict[str, float] = {}


class _CriterionFields(_Strict):
    name: str = Field(min_length=1, max_length=200)
    max_score: Annotated[Decimal, Field(gt=0, le=1000, decimal_places=2)]
    sort_order: int = Field(default=0, ge=0, le=1000)


class CriterionInput(_CriterionFields):
    evaluation_type: Evaluator
    round_id: UUID | None = None

    @model_validator(mode="after")
    def round_for_committee_only(self):
        if (self.evaluation_type == "committee") != (self.round_id is not None):
            raise ValueError("committee criteria belong to a round; the others do not")
        return self


class CriterionChange(_CriterionFields):
    pass


class Criterion(BaseModel):
    criterion_id: UUID
    evaluation_type: Evaluator
    round_id: UUID | None
    name: str
    max_score: float
    sort_order: int
    locked: bool


class EvaluationWindow(BaseModel):
    year_be: int
    opens_on: date | None
    closes_on: date | None
    is_open: bool
