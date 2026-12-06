from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class EvaluationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    student_id: int
    period: str = Field(min_length=1, max_length=20)
    criteria_scores: dict[str, float]
    total_score: float = Field(ge=0, le=100)
    comments: str | None = None

    @field_validator("period")
    @classmethod
    def normalize_period(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("period must not be empty")
        return normalized

    @field_validator("criteria_scores")
    @classmethod
    def validate_criteria(cls, value: dict[str, float]) -> dict[str, float]:
        if not value:
            raise ValueError("criteria_scores must not be empty")
        normalized: dict[str, float] = {}
        for key, score in value.items():
            name = str(key).strip()
            if not name:
                raise ValueError("criteria_scores keys must not be empty")
            if score < 0 or score > 100:
                raise ValueError("criteria scores must be between 0 and 100")
            normalized[name] = score
        return normalized

    @field_validator("comments")
    @classmethod
    def normalize_comments(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class EvaluationResponse(BaseModel):
    evaluation_id: UUID
    student_id: int
    student_code: str | None = None
    student_name: str
    internship_id: UUID
    company_name: str
    position_name: str
    mentor_id: UUID
    period: str
    criteria_scores: dict[str, float]
    total_score: float
    comments: str | None = None
    created_at: datetime
    updated_at: datetime
