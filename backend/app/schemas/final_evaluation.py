"""Score forms for mentors, advisors and committees, and what staff see (R1, R12)."""

from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.grading import EvaluationWindow

Status = Literal["draft", "submitted"]
Score = Annotated[Decimal, Field(ge=0, decimal_places=2)]


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class ScoreInput(_Strict):
    criterion_id: UUID
    score: Score | None


class CommitteeInput(_Strict):
    scores: list[ScoreInput] = Field(max_length=100)
    submit: bool = False

    @model_validator(mode="after")
    def each_criterion_once(self):
        if len({row.criterion_id for row in self.scores}) != len(self.scores):
            raise ValueError("each criterion once")
        return self


class EvaluationInput(CommitteeInput):
    comment: str | None = Field(default=None, max_length=2000)


class CriterionScore(BaseModel):
    criterion_id: UUID
    name: str
    max_score: float
    score: float | None


class EvaluationForm(BaseModel):
    internship_id: UUID
    student_code: str
    student_name: str
    status: Status | None
    comment: str | None
    percent: float | None
    can_edit: bool
    window: EvaluationWindow
    criteria: list[CriterionScore]


class EvaluationStudent(BaseModel):
    internship_id: UUID
    student_code: str
    student_name: str
    status: Status | None


class EvaluationList(BaseModel):
    window: EvaluationWindow
    students: list[EvaluationStudent]


class CommitteeSheet(BaseModel):
    slot_id: UUID
    student_code: str
    student_name: str
    round_name: str
    status: Status | None
    percent: float | None
    can_score: bool
    criteria: list[CriterionScore]
    round_result: float | None  # the chair's, once everyone has submitted


class EvaluatorSummary(BaseModel):
    evaluation_id: UUID | None
    name: str
    status: Status | None
    percent: float | None


class MemberSummary(EvaluatorSummary):
    committee_role: Literal["chair", "member"]


class RoundSummary(BaseModel):
    round_id: UUID
    round_name: str
    slot_id: UUID | None
    percent: float | None  # None until every member has submitted
    members: list[MemberSummary]


class StudentEvaluations(BaseModel):
    internship_id: UUID
    student_code: str
    student_name: str
    mentor: EvaluatorSummary | None  # None: nobody is assigned
    advisor: EvaluatorSummary | None
    rounds: list[RoundSummary]


class ReopenRequest(_Strict):
    reason: str | None = Field(default=None, max_length=500)
