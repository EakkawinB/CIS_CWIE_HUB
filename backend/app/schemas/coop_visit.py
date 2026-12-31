from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator


VisitStatus = Literal["scheduled", "completed", "cancelled"]
Place = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


def _clean(value: str | None) -> str | None:
    return (value or "").strip() or None


class _Body(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Appointment(_Body):
    visit_at: AwareDatetime
    location: Place
    outside_window_reason: str | None = Field(default=None, max_length=500)

    _clean_reason = field_validator("outside_window_reason")(_clean)


class VisitSchedule(Appointment):
    round_no: Literal[1, 2]


class VisitVersion(_Body):
    """``updated_at`` is the version the advisor was looking at."""

    updated_at: datetime


class VisitChange(Appointment, VisitVersion):
    pass


class VisitCancel(VisitVersion):
    reason: str = Field(default="", max_length=500)


class VisitReport(_Body):
    findings: str | None = Field(default=None, max_length=5000)
    mentor_notes: str | None = Field(default=None, max_length=5000)
    student_progress: str | None = Field(default=None, max_length=5000)

    _clean_text = field_validator("findings", "mentor_notes", "student_progress")(_clean)


class SeenAppointment(_Body):
    """What the student had on screen; a report edit must not count as a change."""

    visit_at: AwareDatetime
    location: str


class RescheduleRequest(SeenAppointment):
    reason: str = Field(default="", max_length=500)


class VisitWindows(_Body):
    round1_starts_on: date | None = None
    round1_ends_on: date | None = None
    round2_starts_on: date | None = None
    round2_ends_on: date | None = None

    @model_validator(mode="after")
    def whole_windows(self):
        for first, last in ((self.round1_starts_on, self.round1_ends_on),
                            (self.round2_starts_on, self.round2_ends_on)):
            if (first is None) != (last is None) or (first and last < first):
                raise ValueError("A window needs both dates, in order")
        return self


class _Appointed(BaseModel):
    visit_id: UUID
    round_no: int
    status: VisitStatus
    visit_at: datetime
    location: str
    waiting_new_date: bool


# Students and mentors get their own shapes: no report, no files (R40).
class MentorVisit(_Appointed):
    pass


class StudentVisit(_Appointed):
    acknowledged_at: datetime | None = None
    reschedule_reason: str | None = None
    reschedule_requested_at: datetime | None = None
    reschedule_answered_at: datetime | None = None
    locked: bool
    can_request: bool


class VisitFile(BaseModel):
    file_id: UUID
    file_name: str


class AdvisorVisit(_Appointed):
    acknowledged_at: datetime | None = None
    reschedule_reason: str | None = None
    reschedule_requested_at: datetime | None = None
    reschedule_answered_at: datetime | None = None
    outside_window_reason: str | None = None
    findings: str | None = None
    mentor_notes: str | None = None
    student_progress: str | None = None
    submitted_at: datetime | None = None
    author_name: str | None = None
    files: list[VisitFile] = []
    updated_at: datetime
    # True when an e-mail about this change did not go out.
    email_failed: bool = False


class StudentRound(BaseModel):
    round_no: int
    visit: StudentVisit | None = None


class MentorRound(BaseModel):
    round_no: int
    visit: MentorVisit | None = None


class AdvisorRound(BaseModel):
    round_no: int
    window_starts_on: date | None = None
    window_ends_on: date | None = None
    visit: AdvisorVisit | None = None


class StudentVisits(BaseModel):
    advisor_name: str | None = None
    advisor_email: str | None = None
    complete: bool = False
    rounds: list[StudentRound] = []


class _Placed(BaseModel):
    internship_id: UUID
    student_id: int
    student_code: str | None = None
    student_name: str
    company_name: str
    start_date: date | None = None
    end_date: date | None = None
    complete: bool


class MentorStudentVisits(_Placed):
    advisor_name: str | None = None
    rounds: list[MentorRound]


class AdvisorStudentVisits(_Placed):
    """One row per student; ``writable`` is false once the placement has closed."""

    writable: bool
    advisor_name: str | None = None
    student_email: str | None = None
    student_phone: str | None = None
    rounds: list[AdvisorRound]
