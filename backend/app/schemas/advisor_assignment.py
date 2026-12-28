from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


InternshipStatus = Literal["placed", "closed", "cancelled"]


class AdvisorAssignmentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    student_id: int
    advisor_id: UUID
    over_quota_confirmed: bool = False


class AdvisorBulkAssign(BaseModel):
    model_config = ConfigDict(extra="forbid")

    student_ids: list[int] = Field(min_length=1, max_length=200)
    advisor_id: UUID
    over_quota_confirmed: bool = False


class AdvisorChange(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    advisor_id: UUID
    reason: str = Field(min_length=1, max_length=500)
    over_quota_confirmed: bool = False


class AdvisorQuota(BaseModel):
    """Students per advisor before Staff are warned; None turns the warning off."""

    model_config = ConfigDict(extra="forbid")

    advisor_student_quota: int | None = Field(ge=1, le=1000)


class EligibleStudentResponse(BaseModel):
    student_id: int
    student_code: str | None = None
    student_name: str
    internship_id: UUID
    company_name: str
    position_name: str
    internship_status: InternshipStatus
    start_date: date | None = None
    end_date: date | None = None


class ActiveAdvisorResponse(BaseModel):
    advisor_id: UUID
    advisor_name: str
    department: str | None = None
    student_count: int = 0
    quota: int | None = None


class AdvisorAssignmentResponse(BaseModel):
    assignment_id: UUID
    student_id: int
    student_code: str | None = None
    student_name: str
    advisor_id: UUID
    advisor_name: str
    company_name: str
    position_name: str
    # None when the placement was cancelled: the advisor stays with the student (R35).
    internship_status: InternshipStatus | None = None
    start_date: date | None = None
    end_date: date | None = None
    assigned_at: datetime
    over_quota: bool = False


class AdvisorStudentResponse(BaseModel):
    student_id: int
    student_code: str | None = None
    student_name: str
    email: str
    company_name: str
    position_name: str
    internship_status: InternshipStatus
    start_date: date | None = None
    end_date: date | None = None


class StudentAdvisorResponse(BaseModel):
    advisor_id: UUID | None = None
    advisor_name: str | None = None
