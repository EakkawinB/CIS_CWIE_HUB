"""Exam rooms, rounds, sessions, committees, slots and exam files (module 8a)."""

from datetime import date, datetime, time
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

CommitteeRole = Literal["chair", "member"]


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class _Times(_Strict):
    start_time: time
    end_time: time

    @field_validator("start_time", "end_time")
    @classmethod
    def whole_minutes_without_zone(cls, value: time) -> time:
        if value.tzinfo is not None:
            raise ValueError("times are Bangkok wall-clock times")
        return value.replace(second=0, microsecond=0)

    @model_validator(mode="after")
    def end_after_start(self):
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be after start_time")
        return self


# -- rooms and rounds ---------------------------------------------------------


class RoomInput(_Strict):
    room_code: str = Field(min_length=1, max_length=50)
    building: str | None = Field(default=None, max_length=255)
    capacity: int | None = Field(default=None, ge=1, le=100000)
    equipment: str | None = Field(default=None, max_length=2000)
    is_online: bool = False
    meeting_url: str | None = Field(default=None, max_length=500)
    is_active: bool = True

    @field_validator("meeting_url")
    @classmethod
    def web_link(cls, value: str | None) -> str | None:
        if value and not value.lower().startswith(("https://", "http://")):
            raise ValueError("meeting_url must be a web link")
        return value or None

    @model_validator(mode="after")
    def online_or_seats(self):
        if self.is_online and not self.meeting_url:
            raise ValueError("an online room needs a meeting link")
        if not self.is_online and self.capacity is None:  # (Q9) only online rooms may leave it empty
            raise ValueError("capacity is required")
        return self


class RoomOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    room_id: UUID
    room_code: str
    building: str | None
    capacity: int | None
    equipment: str | None
    is_online: bool
    meeting_url: str | None
    is_active: bool


class RoundInput(_Strict):
    name: str = Field(min_length=1, max_length=100)
    round_order: int = Field(ge=1, le=20)


class RoundOut(BaseModel):
    round_id: UUID
    name: str
    round_order: int
    in_use: bool


# -- sessions -----------------------------------------------------------------


class MemberInput(_Strict):
    user_id: UUID
    committee_role: CommitteeRole


class CommitteeChange(_Strict):
    members: list[MemberInput] = Field(max_length=20)
    reason: str | None = Field(default=None, max_length=500)


class SessionCreate(_Times):
    round_id: UUID
    room_id: UUID
    exam_date: date
    committee: list[MemberInput] = Field(default_factory=list, max_length=20)


class SessionChange(_Times):
    room_id: UUID
    exam_date: date
    updated_at: datetime


class Reason(_Strict):
    reason: str | None = Field(default=None, max_length=500)


class SlotCreate(_Times):
    internship_id: UUID


class SlotChange(_Times):
    session_id: UUID


class Person(BaseModel):
    user_id: UUID
    name: str
    roles: list[str]


class ExamFile(BaseModel):
    document_id: UUID
    file_name: str
    uploaded_at: datetime


class Member(BaseModel):
    user_id: UUID
    name: str
    committee_role: CommitteeRole


class StaffSlot(BaseModel):
    slot_id: UUID
    internship_id: UUID
    student_code: str
    student_name: str
    start_time: time
    end_time: time
    documents: list[ExamFile]
    warnings: list[str]


class StaffSession(BaseModel):
    session_id: UUID
    round_id: UUID
    round_name: str
    round_order: int
    room: RoomOut
    exam_date: date
    start_time: time
    end_time: time
    status: str
    published_at: datetime | None
    cancel_reason: str | None
    updated_at: datetime
    ready: bool
    committee: list[Member]
    slots: list[StaffSlot]
    # E-mails that did not go out after this change.
    email_failed: int = 0


class Unscheduled(BaseModel):
    internship_id: UUID
    student_code: str
    student_name: str
    company_name: str
    advisor_name: str | None


# -- student, committee, advisor ----------------------------------------------


class CommitteeName(BaseModel):
    name: str
    committee_role: CommitteeRole


class StudentSlot(BaseModel):
    slot_id: UUID
    exam_date: date
    start_time: time
    end_time: time
    room_code: str
    building: str | None
    is_online: bool
    meeting_url: str | None
    committee: list[CommitteeName]
    documents: list[ExamFile]
    can_upload: bool
    upload_closes_at: datetime


class StudentRound(BaseModel):
    round_id: UUID
    name: str
    round_order: int
    slot: StudentSlot | None


class StudentExam(BaseModel):
    rounds: list[StudentRound]


class MemberSlot(BaseModel):
    slot_id: UUID
    student_code: str
    student_name: str
    start_time: time
    end_time: time
    documents: list[ExamFile]


class MemberSession(BaseModel):
    session_id: UUID
    round_name: str
    round_order: int
    exam_date: date
    start_time: time
    end_time: time
    room_code: str
    building: str | None
    is_online: bool
    meeting_url: str | None
    my_committee_role: CommitteeRole
    committee: list[CommitteeName]
    slots: list[MemberSlot]


class AdviseeExam(BaseModel):
    student_code: str
    student_name: str
    round_name: str
    round_order: int
    exam_date: date
    start_time: time
    end_time: time
    room_code: str
    building: str | None
    is_online: bool
