"""The exam timetable: rooms, rounds, sessions, committees, slots and files (R2, R11, R12).

Rules tagged (Qn) are provisional until Night answers question n of the module 8
plan; each one lives in one place here. Locks are taken on sessions first (id
order), then on placements or committee members' accounts (id order).
"""

import logging
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import HTTPException, UploadFile
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.academic_year import current_academic_year
from app.core.identity import get_advisor_for_user, get_staff_for_user, get_student_for_user
from app.core.rbac import ROLE_ADVISOR, ROLE_STAFF, normalize_role
from app.core.round_phase import BANGKOK
from app.models.advisor import Advisor
from app.models.advisor_assignment import AdvisorStudentAssignment
from app.models.cwie_setting import CwieSetting
from app.models.exam import ExamCommittee, ExamDocument, ExaminationRound, ExamSession, ExamSlot, Room
from app.models.final_evaluation import CommitteeEvaluation, CommitteeScore
from app.models.grading import EvaluationCriterion
from app.models.internship import Internship
from app.models.staff import Staff
from app.models.student import Student
from app.models.system_setting import SystemSetting
from app.models.user import User
from app.schemas.exam import (
    AdviseeExam, CommitteeChange, CommitteeName, ExamFile, Member, MemberInput, MemberSession, MemberSlot,
    Person, RoomInput, RoomOut, RoundInput, RoundOut, SessionChange, SessionCreate, SlotChange, SlotCreate,
    StaffSession, StaffSlot, StudentExam, StudentRound, StudentSlot, Unscheduled,
)
from app.schemas.student_document import DocumentLink
from app.services.mentor_invitation_service import THAI_MONTHS
from app.services.role_service import holds_role
from app.services.student_document_service import EXTENSION, PPTX, _link, _read, _remove_quietly, _store
from app.services.week_service import not_found, placement_of, refuse, require_note, require_same_version, utc

logger = logging.getLogger(__name__)

MAX_FILES = 5  # (Q25)
EXAM_UPLOAD_DEFAULT_MB = 25  # R12
FILE_TYPES = {"application/pdf": (".pdf",), PPTX: (".pptx",)}
Notice = tuple[str, str, list[str]]

TIMETABLE = "ตารางสอบสหกิจศึกษา - CIS CWIE Hub"
CHANGED = "เปลี่ยนตารางสอบสหกิจศึกษา - CIS CWIE Hub"
CANCELLED = "ยกเลิกนัดสอบสหกิจศึกษา - CIS CWIE Hub"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _name(person) -> str:
    return f"{person.first_name or ''} {person.last_name or ''}".strip()


def _starts(day: date, at: time) -> datetime:
    return datetime.combine(day, at, BANGKOK)


def _overlaps(start: time, end: time, other_start: time, other_end: time) -> bool:
    return start < other_end and other_start < end


def _day_text(day: date) -> str:
    return f"{day.day} {THAI_MONTHS[day.month - 1]} {day.year + 543}"


def _place(room: Room) -> str:
    if room.is_online:
        return f"ออนไลน์: {room.meeting_url}"
    return "ห้อง " + room.room_code + (f" {room.building}" if room.building else "")


def _commit(db: Session, code: str = "changed", message: str = "ข้อมูลถูกแก้พร้อมกัน กรุณาโหลดใหม่") -> None:
    """The database has the last word when two people save at once."""
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise refuse(code, message) from None


def _year(db: Session):
    year = current_academic_year(db)
    if year is None:
        raise refuse("no_current_year", "ยังไม่ได้ตั้งรอบปีการศึกษาปัจจุบัน", 404)
    return year


def _names(db: Session, user_ids) -> dict[UUID, str]:
    """An advisor's own name wins when the account is both."""
    ids = list(user_ids)
    names = {row.user_id: _name(row) for row in db.query(Staff).filter(Staff.user_id.in_(ids))}
    names.update({row.user_id: _name(row) for row in db.query(Advisor).filter(Advisor.user_id.in_(ids))})
    return names


def _email_of(student: Student) -> str:
    return student.user.email if student.user else student.email


# -- rooms and rounds ---------------------------------------------------------


def list_rooms(db: Session) -> list[RoomOut]:
    return [RoomOut.model_validate(row) for row in db.query(Room).order_by(Room.room_code)]


def save_room(db: Session, data: RoomInput, room_id: UUID | None = None) -> RoomOut:
    room = Room() if room_id is None else db.get(Room, room_id)
    if room is None:
        raise not_found()
    taken = db.query(Room.room_id).filter(func.lower(Room.room_code) == data.room_code.lower())
    if room_id is not None:
        taken = taken.filter(Room.room_id != room_id)
    if taken.first():
        raise refuse("room_code_taken", "มีห้องรหัสนี้แล้ว")
    for field, value in data.model_dump().items():
        setattr(room, field, value)
    room.updated_at = _now()
    db.add(room)
    _commit(db, "room_code_taken", "มีห้องรหัสนี้แล้ว")
    return RoomOut.model_validate(room)


def _round_out(db: Session, row: ExaminationRound) -> RoundOut:
    used = db.query(ExamSession.exam_session_id).filter(
        ExamSession.examination_round_id == row.round_id).first() is not None
    return RoundOut(round_id=row.round_id, name=row.name, round_order=row.round_order, in_use=used)


def _rounds_of(db: Session, academic_year_id: UUID) -> list[ExaminationRound]:
    return db.query(ExaminationRound).filter(ExaminationRound.academic_year_id == academic_year_id).order_by(
        ExaminationRound.round_order).all()


def _round(db: Session, round_id: UUID) -> ExaminationRound:
    """Staff work on the current year's rounds."""
    row = db.get(ExaminationRound, round_id)
    if row is None or row.academic_year_id != _year(db).year_id:
        raise not_found()
    return row


def list_rounds(db: Session) -> list[RoundOut]:
    return [_round_out(db, row) for row in _rounds_of(db, _year(db).year_id)]


def save_round(db: Session, data: RoundInput, round_id: UUID | None = None) -> RoundOut:
    if round_id is None:
        row = ExaminationRound(academic_year_id=_year(db).year_id)
    else:
        row = _round(db, round_id)
        # Slots already rely on which round comes first.
        if data.round_order != row.round_order and _round_out(db, row).in_use:
            raise refuse("round_in_use", "รอบนี้มีรอบสอบแล้ว เปลี่ยนลำดับไม่ได้")
    clash = db.query(ExaminationRound.round_id).filter(
        ExaminationRound.academic_year_id == row.academic_year_id,
        ExaminationRound.round_order == data.round_order)
    if round_id is not None:
        clash = clash.filter(ExaminationRound.round_id != round_id)
    if clash.first():
        raise refuse("round_order_taken", "มีรอบลำดับนี้แล้ว")
    row.name, row.round_order, row.updated_at = data.name, data.round_order, _now()
    db.add(row)
    _commit(db, "round_order_taken", "มีรอบลำดับนี้แล้ว")
    return _round_out(db, row)


def delete_round(db: Session, round_id: UUID) -> None:
    row = _round(db, round_id)
    if _round_out(db, row).in_use:
        raise refuse("round_in_use", "รอบนี้มีรอบสอบแล้ว ลบไม่ได้")
    if db.query(EvaluationCriterion.criterion_id).filter(
            EvaluationCriterion.examination_round_id == round_id).first():
        raise refuse("round_in_use", "รอบนี้มีหัวข้อคะแนนแล้ว ลบหัวข้อก่อน")
    db.delete(row)
    _commit(db, "round_in_use", "รอบนี้มีรอบสอบแล้ว ลบไม่ได้")


# -- rules shared by sessions and slots --------------------------------------


def _session(db: Session, session_id: UUID) -> ExamSession:
    """A session of the current year, locked until the caller commits."""
    session = db.query(ExamSession).filter(
        ExamSession.exam_session_id == session_id).populate_existing().with_for_update().first()
    if session is None or session.round.academic_year_id != _year(db).year_id:
        raise not_found()
    return session


def _require_open(session: ExamSession) -> None:
    if session.status == "cancelled":
        raise refuse("session_cancelled", "รอบสอบนี้ถูกยกเลิกแล้ว")


def _members(session: ExamSession) -> list[ExamCommittee]:
    return [row for row in session.members if row.removed_at is None]


def _booked(session: ExamSession) -> list[ExamSlot]:
    return [row for row in session.slots if row.status == "scheduled"]


def _require_unscored(db: Session, slot_ids: list[UUID]) -> None:
    """(Q21) once a committee has put a score on a time, that time stays. Callers hold the session lock."""
    if db.query(CommitteeScore.id).join(
            CommitteeEvaluation,
            CommitteeEvaluation.committee_evaluation_id == CommitteeScore.committee_evaluation_id).filter(
            CommitteeEvaluation.slot_id.in_(slot_ids)).first():
        raise refuse("scored", "มีคะแนนสอบแล้ว แก้เวลานี้ไม่ได้")


def _complete(roles: list[str]) -> bool:
    """R2: one chair and at least one other member."""
    return roles.count("chair") == 1 and len(roles) >= 2


def _incomplete() -> HTTPException:
    return refuse("committee_incomplete", "ต้องมีประธาน 1 คนและกรรมการอย่างน้อย 1 คน")


def _free_room(db: Session, room_id: UUID, current_room_id: UUID | None, day: date, start: time, end: time,
               session_id: UUID | None = None) -> Room:
    room = db.get(Room, room_id)
    if room is None:
        raise not_found()
    if not room.is_active and room.room_id != current_room_id:  # (Q15)
        raise refuse("room_inactive", "ห้องนี้ปิดใช้งานแล้ว")
    # (Q13) online rooms are held to the same rule: one session at a time.
    for other in db.query(ExamSession).filter(
            ExamSession.room_id == room_id, ExamSession.exam_date == day, ExamSession.status != "cancelled"):
        if other.exam_session_id != session_id and _overlaps(start, end, other.start_time, other.end_time):
            raise refuse("room_busy", f"ห้องนี้มีรอบสอบอื่น {other.start_time:%H:%M}–{other.end_time:%H:%M}")
    return room


def _people(db: Session, user_ids: list[UUID] | None = None) -> dict[UUID, Person]:
    """Active advisors and staff who have a profile to be named by (R2)."""
    found: dict[UUID, Person] = {}
    for role, model in ((ROLE_STAFF, Staff), (ROLE_ADVISOR, Advisor)):
        query = db.query(model).join(User, User.user_id == model.user_id).filter(
            User.is_active.is_(True), holds_role(role))
        if user_ids is not None:
            query = query.filter(model.user_id.in_(user_ids))
        for row in query:
            person = found.setdefault(row.user_id, Person(user_id=row.user_id, name=_name(row), roles=[]))
            person.name = _name(row)
            person.roles.append(role)
    return found


def list_people(db: Session) -> list[Person]:
    return sorted(_people(db).values(), key=lambda person: person.name)


def _check_members(db: Session, members: list[MemberInput]) -> None:
    ids = [member.user_id for member in members]
    if len(ids) != len(set(ids)):
        raise refuse("member_twice", "มีกรรมการซ้ำในรายชื่อ")
    if sum(member.committee_role == "chair" for member in members) > 1:
        raise refuse("one_chair", "ประธานมีได้ 1 คน")
    if len(_people(db, ids)) != len(ids):
        raise refuse("not_eligible", "กรรมการต้องเป็นอาจารย์หรือเจ้าหน้าที่ที่บัญชียังใช้งาน")


def _free_people(db: Session, user_ids: list[UUID], day: date, start: time, end: time,
                 session_id: UUID | None = None) -> None:
    """R2: nobody sits in two places at once."""
    if not user_ids:
        return
    # Two staff saving at once must not both find the same person free.
    db.query(User.user_id).filter(User.user_id.in_(user_ids)).order_by(User.user_id).with_for_update().all()
    busy = db.query(ExamCommittee.user_id, ExamSession.start_time, ExamSession.end_time).join(
        ExamSession, ExamSession.exam_session_id == ExamCommittee.exam_session_id).filter(
        ExamCommittee.user_id.in_(user_ids), ExamCommittee.removed_at.is_(None),
        ExamSession.exam_date == day, ExamSession.status != "cancelled")
    if session_id is not None:
        busy = busy.filter(ExamSession.exam_session_id != session_id)
    names = _names(db, user_ids)
    clashes = [f"{names.get(user_id, '')} มีรอบอื่น {first:%H:%M}–{last:%H:%M}"
               for user_id, first, last in busy if _overlaps(start, end, first, last)]
    if clashes:
        raise refuse("committee_busy", " · ".join(sorted(clashes)))


def _lock_placements(db: Session, internship_ids: list[UUID]) -> None:
    """The row a placement cancellation locks, so booking and cancelling take turns."""
    db.query(Internship.internship_id).filter(Internship.internship_id.in_(internship_ids)).order_by(
        Internship.internship_id).with_for_update().all()


def _check_round_order(db: Session, internship_id: UUID, round_: ExaminationRound, starts: datetime) -> None:
    """(Q19) a later round sits later; booking them in any order is fine."""
    others = db.query(ExamSlot.start_time, ExamSession.exam_date, ExaminationRound.round_order).join(
        ExamSession, ExamSession.exam_session_id == ExamSlot.exam_session_id).join(
        ExaminationRound, ExaminationRound.round_id == ExamSlot.examination_round_id).filter(
        ExamSlot.internship_id == internship_id, ExamSlot.status == "scheduled",
        ExamSlot.examination_round_id != round_.round_id)
    for start, day, order in others:
        other = _starts(day, start)
        if (order < round_.round_order and other >= starts) or (order > round_.round_order and other <= starts):
            raise refuse("round_order", "รอบหลังต้องสอบหลังรอบก่อน")


def _check_slot_time(session: ExamSession, start: time, end: time, slot_id: UUID | None = None) -> None:
    if start < session.start_time or end > session.end_time:
        raise refuse("slot_outside_session", "เวลานัดต้องอยู่ในช่วงเวลาของรอบสอบ")
    for other in _booked(session):
        if other.slot_id != slot_id and _overlaps(start, end, other.start_time, other.end_time):
            raise refuse("slot_busy", "เวลานี้ซ้อนกับนัดของนักศึกษาคนอื่น")


def _adopt_files(db: Session, slot: ExamSlot) -> None:
    """Files handed in for a cancelled time move to the next time the student is shown.

    Never to a draft one: dropping a draft time would take the files with it.
    """
    dropped = db.query(ExamSlot.slot_id).filter(
        ExamSlot.internship_id == slot.internship_id,
        ExamSlot.examination_round_id == slot.examination_round_id, ExamSlot.status == "cancelled")
    db.query(ExamDocument).filter(ExamDocument.slot_id.in_(dropped)).update(
        {ExamDocument.slot_id: slot.slot_id}, synchronize_session=False)


def _bookable(db: Session, internship_id: UUID, round_: ExaminationRound) -> Internship:
    """(Q18) any confirmed placement of the round's year."""
    internship = db.get(Internship, internship_id, with_for_update=True, populate_existing=True)
    if (internship is None or internship.status == "cancelled"
            or internship.student.academic_year_id != round_.academic_year_id):
        raise refuse("not_eligible", "ไม่พบที่ฝึกที่จัดสอบได้", 404)
    return internship


# -- e-mail -------------------------------------------------------------------


def _student_notice(slot: ExamSlot, session: ExamSession, subject: str, head: str) -> Notice:
    student = slot.internship.student
    return (_email_of(student), subject, [
        f"เรียน {student.first_name}", head,
        f"{session.round.name}: {_day_text(session.exam_date)} {slot.start_time:%H:%M}–{slot.end_time:%H:%M} น.",
        _place(session.room),
    ])


def _member_notices(db: Session, session: ExamSession, user_ids: list[UUID], subject: str,
                    head: str) -> list[Notice]:
    names = _names(db, user_ids)
    accounts = db.query(User.user_id, User.email).filter(User.user_id.in_(user_ids))
    return [(email, subject, [
        f"เรียน {names.get(user_id, '')}", head,
        f"{session.round.name}: {_day_text(session.exam_date)} "
        f"{session.start_time:%H:%M}–{session.end_time:%H:%M} น.",
        _place(session.room),
    ]) for user_id, email in accounts]


def _everyone(db: Session, session: ExamSession, subject: str, head: str) -> list[Notice]:
    """(Q23) the students booked in it and its committee."""
    return [_student_notice(slot, session, subject, head) for slot in _booked(session)] + _member_notices(
        db, session, [row.user_id for row in _members(session)], subject, head)


# -- staff: sessions and slots ------------------------------------------------


def _files(slot: ExamSlot) -> list[ExamFile]:
    return [ExamFile(document_id=row.document_id, file_name=row.file_name, uploaded_at=utc(row.uploaded_at))
            for row in slot.documents]


def _advisor_user_ids(db: Session, student_ids: list[int]) -> dict[int, UUID]:
    rows = db.query(AdvisorStudentAssignment.student_id, Advisor.user_id).join(
        Advisor, Advisor.advisor_id == AdvisorStudentAssignment.advisor_id).filter(
        AdvisorStudentAssignment.student_id.in_(student_ids), AdvisorStudentAssignment.status == "active")
    return dict(rows.all())


def _staff_session(db: Session, session: ExamSession) -> StaffSession:
    members = _members(session)
    slots = _booked(session)
    names = _names(db, [row.user_id for row in members])
    sitting = {row.user_id for row in members}
    advisors = _advisor_user_ids(db, [slot.internship.student_id for slot in slots])
    return StaffSession(
        session_id=session.exam_session_id, round_id=session.examination_round_id, round_name=session.round.name,
        round_order=session.round.round_order, room=RoomOut.model_validate(session.room),
        exam_date=session.exam_date, start_time=session.start_time, end_time=session.end_time,
        status=session.status, published_at=utc(session.published_at), cancel_reason=session.cancel_reason,
        updated_at=utc(session.updated_at), ready=_complete([row.committee_role for row in members]),
        committee=[Member(user_id=row.user_id, name=names.get(row.user_id, ""), committee_role=row.committee_role)
                   for row in sorted(members, key=lambda row: (row.committee_role != "chair",
                                                               names.get(row.user_id, "")))],
        slots=[StaffSlot(
            slot_id=slot.slot_id, internship_id=slot.internship_id,
            student_code=slot.internship.student.student_id, student_name=_name(slot.internship.student),
            start_time=slot.start_time, end_time=slot.end_time, documents=_files(slot),
            # R12: allowed, but Staff see it.
            warnings=["advisor_on_committee"] if advisors.get(slot.internship.student_id) in sitting else [],
        ) for slot in slots],
    )


def list_sessions(db: Session) -> list[StaffSession]:
    rows = db.query(ExamSession).join(ExaminationRound).filter(
        ExaminationRound.academic_year_id == _year(db).year_id).order_by(
        ExamSession.exam_date, ExamSession.start_time, ExamSession.room_id)
    return [_staff_session(db, row) for row in rows]


def create_session(db: Session, data: SessionCreate) -> StaffSession:
    round_ = _round(db, data.round_id)
    _free_room(db, data.room_id, None, data.exam_date, data.start_time, data.end_time)
    _check_members(db, data.committee)
    _free_people(db, [row.user_id for row in data.committee], data.exam_date, data.start_time, data.end_time)
    session = ExamSession(
        examination_round_id=round_.round_id, room_id=data.room_id, exam_date=data.exam_date,
        start_time=data.start_time, end_time=data.end_time, status="draft", updated_at=_now(),
        members=[ExamCommittee(user_id=row.user_id, committee_role=row.committee_role) for row in data.committee],
    )
    db.add(session)
    _commit(db, "room_busy", "ห้องนี้มีรอบสอบอื่นในเวลานี้")
    return _staff_session(db, session)


def update_session(db: Session, session_id: UUID,
                   data: SessionChange) -> tuple[StaffSession, list[Notice], dict]:
    session = _session(db, session_id)
    _require_open(session)
    require_same_version(session, data.updated_at)
    _require_unscored(db, [slot.slot_id for slot in _booked(session)])
    _free_room(db, data.room_id, session.room_id, data.exam_date, data.start_time, data.end_time, session_id)
    _free_people(db, [row.user_id for row in _members(session)], data.exam_date, data.start_time,
                 data.end_time, session_id)
    _lock_placements(db, [slot.internship_id for slot in _booked(session)])
    for slot in _booked(session):
        if slot.start_time < data.start_time or slot.end_time > data.end_time:
            raise refuse("slot_outside_session", "มีนัดของนักศึกษาอยู่นอกเวลาใหม่ ย้ายหรือยกเลิกนัดก่อน")
        if data.exam_date != session.exam_date:
            _check_round_order(db, slot.internship_id, session.round, _starts(data.exam_date, slot.start_time))
    before = (session.room_id, session.exam_date, session.start_time, session.end_time)
    old = dict(zip(("room_id", "exam_date", "start_time", "end_time"), map(str, before)))
    after = (data.room_id, data.exam_date, data.start_time, data.end_time)
    session.room_id, session.exam_date, session.start_time, session.end_time = after
    session.updated_at = _now()
    _commit(db, "room_busy", "ห้องนี้มีรอบสอบอื่นในเวลานี้")
    # (Q21) editable until scores exist; everyone hears of it.
    notices = (_everyone(db, session, CHANGED, "ตารางสอบมีการเปลี่ยนแปลง")
               if session.status == "published" and before != after else [])
    return _staff_session(db, session), notices, old


def change_committee(db: Session, session_id: UUID, data: CommitteeChange,
                     actor_user_id: UUID) -> tuple[StaffSession, list[Notice], dict]:
    session = _session(db, session_id)
    _require_open(session)
    _check_members(db, data.members)
    wanted = {row.user_id: row.committee_role for row in data.members}
    current = {row.user_id: row for row in _members(session)}
    removed = [row for user_id, row in current.items() if user_id not in wanted]
    added = [user_id for user_id in wanted if user_id not in current]
    published = session.status == "published"
    reason = (data.reason or "").strip()
    if published:
        if removed:
            reason = require_note(data.reason)  # (Q42, R13)
        if not _complete(list(wanted.values())):
            raise _incomplete()
    _free_people(db, added, session.exam_date, session.start_time, session.end_time, session_id)

    for row in removed:
        if published:
            row.removed_at, row.removed_reason, row.removed_by = _now(), reason, actor_user_id
        else:
            session.members.remove(row)  # nothing ever happened under a draft
    # Demote before promoting: there is only ever one chair.
    for role in ("member", "chair"):
        db.flush()
        for user_id, row in current.items():
            if wanted.get(user_id) == role:
                row.committee_role = role
    db.flush()
    for user_id in added:
        session.members.append(ExamCommittee(user_id=user_id, committee_role=wanted[user_id]))
    session.updated_at = _now()
    _commit(db)
    notices = _member_notices(db, session, added, TIMETABLE, "คุณเป็นกรรมการสอบในรอบนี้") if published else []
    details = {"added": [str(user_id) for user_id in added], "removed": [str(row.user_id) for row in removed],
               "reason": reason or None}
    return _staff_session(db, session), notices, details


def publish(db: Session, session_id: UUID) -> tuple[StaffSession, list[Notice]]:
    session = _session(db, session_id)
    _require_open(session)
    if session.status == "published":
        raise refuse("already_published", "ประกาศรอบสอบนี้แล้ว")
    if not _complete([row.committee_role for row in _members(session)]):  # (Q20) slots may come later
        raise _incomplete()
    session.status, session.published_at = "published", _now()
    session.updated_at = session.published_at
    for slot in _booked(session):
        _adopt_files(db, slot)
    _commit(db)
    return _staff_session(db, session), _everyone(db, session, TIMETABLE, "ประกาศตารางสอบแล้ว")


def cancel_session(db: Session, session_id: UUID,
                   reason: str | None) -> tuple[StaffSession | None, list[Notice], str | None]:
    """A session never published just goes; a published one stays, with why (Q22)."""
    session = _session(db, session_id)
    _require_open(session)
    _require_unscored(db, [slot.slot_id for slot in _booked(session)])
    if session.published_at is None:
        db.delete(session)
        _commit(db)
        return None, [], None
    reason = require_note(reason)
    notices = _everyone(db, session, CANCELLED, f"ยกเลิกรอบสอบ เหตุผล: {reason}")
    for slot in _booked(session):
        slot.status, slot.cancel_reason, slot.updated_at = "cancelled", reason, _now()
    session.status, session.cancel_reason, session.updated_at = "cancelled", reason, _now()
    _commit(db)
    return _staff_session(db, session), notices, reason


def create_slot(db: Session, session_id: UUID, data: SlotCreate) -> tuple[StaffSession, list[Notice], UUID]:
    session = _session(db, session_id)
    _require_open(session)
    internship = _bookable(db, data.internship_id, session.round)
    _check_slot_time(session, data.start_time, data.end_time)
    mine = db.query(ExamSlot).filter(
        ExamSlot.internship_id == internship.internship_id,
        ExamSlot.examination_round_id == session.examination_round_id)
    if mine.filter(ExamSlot.status == "scheduled").first():
        raise refuse("already_scheduled", "นักศึกษาคนนี้มีนัดในรอบนี้แล้ว")
    _check_round_order(db, internship.internship_id, session.round, _starts(session.exam_date, data.start_time))
    slot = ExamSlot(exam_session_id=session.exam_session_id, examination_round_id=session.examination_round_id,
                    internship_id=internship.internship_id, start_time=data.start_time, end_time=data.end_time,
                    status="scheduled", updated_at=_now())
    session.slots.append(slot)
    try:
        db.flush()
    except IntegrityError:  # booked into another session at the same moment
        db.rollback()
        raise refuse("already_scheduled", "นักศึกษาคนนี้มีนัดในรอบนี้แล้ว") from None
    if session.status == "published":
        _adopt_files(db, slot)
    _commit(db)
    notices = ([_student_notice(slot, session, TIMETABLE, "คุณมีนัดสอบแล้ว")]
               if session.status == "published" else [])
    return _staff_session(db, session), notices, slot.slot_id


def _slot(db: Session, slot_id: UUID) -> ExamSlot:
    slot = db.get(ExamSlot, slot_id, populate_existing=True)
    if slot is None:
        raise not_found()
    if slot.status != "scheduled":
        raise refuse("slot_cancelled", "นัดนี้ถูกยกเลิกแล้ว")
    return slot


def move_slot(db: Session, slot_id: UUID, data: SlotChange) -> tuple[StaffSession, list[Notice], dict]:
    source_id = _slot(db, slot_id).exam_session_id
    # Locked in id order, so two staff moving in opposite directions cannot block each other.
    sessions = {one: _session(db, one) for one in sorted({source_id, data.session_id}, key=str)}
    source, target = sessions[source_id], sessions[data.session_id]
    slot = _slot(db, slot_id)
    if slot.exam_session_id != source_id:  # moved by someone else before we got the lock
        raise refuse("changed", "ข้อมูลถูกแก้พร้อมกัน กรุณาโหลดใหม่")
    _lock_placements(db, [slot.internship_id])
    _require_unscored(db, [slot_id])
    _require_open(target)
    if target.examination_round_id != slot.examination_round_id:
        raise refuse("other_round", "ย้ายได้เฉพาะรอบเดียวกัน")
    if source.published_at is not None and target.status != "published":
        raise refuse("target_not_published", "นักศึกษาเห็นนัดนี้แล้ว ย้ายไปได้เฉพาะรอบสอบที่ประกาศแล้ว")
    _check_slot_time(target, data.start_time, data.end_time, slot_id)
    _check_round_order(db, slot.internship_id, target.round, _starts(target.exam_date, data.start_time))
    old = {"session_id": str(source_id), "start_time": str(slot.start_time), "end_time": str(slot.end_time)}
    changed = (source_id, slot.start_time, slot.end_time) != (data.session_id, data.start_time, data.end_time)
    slot.exam_session_id = data.session_id
    slot.start_time, slot.end_time, slot.updated_at = data.start_time, data.end_time, _now()
    if target.status == "published":
        _adopt_files(db, slot)
    _commit(db)
    notices = ([_student_notice(slot, target, CHANGED, "นัดสอบของคุณเปลี่ยนแปลง")]
               if target.status == "published" and changed else [])
    return _staff_session(db, target), notices, old


def cancel_slot(db: Session, slot_id: UUID,
                reason: str | None) -> tuple[StaffSession, list[Notice], str | None]:
    session = _session(db, _slot(db, slot_id).exam_session_id)
    slot = _slot(db, slot_id)
    if slot.exam_session_id != session.exam_session_id:
        raise refuse("changed", "ข้อมูลถูกแก้พร้อมกัน กรุณาโหลดใหม่")
    _require_unscored(db, [slot_id])
    notices: list[Notice] = []
    if session.published_at is None:
        session.slots.remove(slot)
        reason = None
    else:
        reason = require_note(reason)  # (Q22)
        notices = [_student_notice(slot, session, CANCELLED, f"ยกเลิกนัดสอบ เหตุผล: {reason}")]
        slot.status, slot.cancel_reason, slot.updated_at = "cancelled", reason, _now()
    _commit(db)
    return _staff_session(db, session), notices, reason


def cancel_open_slots(db: Session, internship_id: UUID, reason: str) -> None:
    """A cancelled placement sits no exam; the caller commits."""
    for slot in db.query(ExamSlot).filter(
            ExamSlot.internship_id == internship_id, ExamSlot.status == "scheduled").with_for_update():
        if slot.session.published_at is None:
            db.delete(slot)
        else:
            slot.status, slot.cancel_reason, slot.updated_at = "cancelled", reason, _now()


def unscheduled(db: Session, round_id: UUID) -> list[Unscheduled]:
    round_ = _round(db, round_id)
    booked = db.query(ExamSlot.internship_id).filter(
        ExamSlot.examination_round_id == round_id, ExamSlot.status == "scheduled")
    placements = db.query(Internship).join(Student, Student.id == Internship.student_id).filter(
        Student.academic_year_id == round_.academic_year_id, Internship.status != "cancelled",
        Internship.internship_id.notin_(booked)).order_by(Student.student_id).all()
    advisors = dict(db.query(AdvisorStudentAssignment.student_id, Advisor).join(
        Advisor, Advisor.advisor_id == AdvisorStudentAssignment.advisor_id).filter(
        AdvisorStudentAssignment.student_id.in_([row.student_id for row in placements]),
        AdvisorStudentAssignment.status == "active").all())
    return [Unscheduled(
        internship_id=row.internship_id, student_code=row.student.student_id, student_name=_name(row.student),
        company_name=row.position.company.company_name,
        advisor_name=_name(advisors[row.student_id]) if row.student_id in advisors else None,
    ) for row in placements]


def staff_link(db: Session, document_id: UUID) -> DocumentLink:
    row = db.get(ExamDocument, document_id)
    if row is None:
        raise not_found()
    return _link(row.file_path)


# -- students -----------------------------------------------------------------


def _closes_at(db: Session, academic_year_id: UUID, session: ExamSession, slot: ExamSlot) -> datetime:
    """(Q3) when the slot starts, or earlier if Staff set a number of days."""
    starts = _starts(session.exam_date, slot.start_time)
    setting = db.query(CwieSetting).filter(CwieSetting.academic_year_id == academic_year_id).first()
    if setting is None or setting.exam_document_deadline_days is None:
        return starts
    last = session.exam_date - timedelta(days=setting.exam_document_deadline_days)
    return min(starts, _starts(last, time(23, 59)))


def _published_slots(db: Session, *where) -> list[ExamSlot]:
    return db.query(ExamSlot).join(ExamSession, ExamSession.exam_session_id == ExamSlot.exam_session_id).filter(
        ExamSlot.status == "scheduled", ExamSession.status == "published", *where).order_by(
        ExamSession.exam_date, ExamSlot.start_time).all()


def _committee_names(db: Session, session: ExamSession) -> list[CommitteeName]:
    members = _members(session)
    names = _names(db, [row.user_id for row in members])
    return [CommitteeName(name=names.get(row.user_id, ""), committee_role=row.committee_role)
            for row in sorted(members, key=lambda row: (row.committee_role != "chair",
                                                        names.get(row.user_id, "")))]


def student_exam(db: Session, current_user: dict) -> StudentExam:
    student = get_student_for_user(db, current_user)
    placement = placement_of(db, student.id)
    slots = {} if placement is None else {
        row.examination_round_id: row
        for row in _published_slots(db, ExamSlot.internship_id == placement.internship_id)}
    rounds = []
    for round_ in _rounds_of(db, student.academic_year_id):
        slot = slots.get(round_.round_id)
        shown = None
        if slot is not None:
            session = slot.session
            closes = _closes_at(db, student.academic_year_id, session, slot)
            shown = StudentSlot(
                slot_id=slot.slot_id, exam_date=session.exam_date, start_time=slot.start_time,
                end_time=slot.end_time, room_code=session.room.room_code, building=session.room.building,
                is_online=session.room.is_online, meeting_url=session.room.meeting_url,
                committee=_committee_names(db, session), documents=_files(slot),
                can_upload=_now() < closes, upload_closes_at=closes)
        rounds.append(StudentRound(round_id=round_.round_id, name=round_.name, round_order=round_.round_order,
                                   slot=shown))
    return StudentExam(rounds=rounds)


def _my_slot(db: Session, current_user: dict, slot_id: UUID, lock: bool = False) -> tuple[Student, ExamSlot]:
    """The student's own published time; anything else does not exist for them."""
    student = get_student_for_user(db, current_user)
    placement = placement_of(db, student.id)
    query = db.query(ExamSlot).filter(ExamSlot.slot_id == slot_id)
    slot = (query.with_for_update() if lock else query).first()
    if (slot is None or placement is None or slot.internship_id != placement.internship_id
            or slot.status != "scheduled" or slot.session.status != "published"):
        raise not_found()
    return student, slot


def _require_open_upload(db: Session, student: Student, slot: ExamSlot) -> None:
    if _now() >= _closes_at(db, student.academic_year_id, slot.session, slot):
        raise refuse("upload_closed", "ปิดรับเอกสารสอบแล้ว")


def _require_room_for_file(db: Session, student: Student, slot: ExamSlot) -> None:
    _require_open_upload(db, student, slot)
    if len(slot.documents) >= MAX_FILES:
        raise refuse("too_many_files", f"แนบได้ไม่เกิน {MAX_FILES} ไฟล์")


def upload_document(db: Session, current_user: dict, slot_id: UUID, file: UploadFile) -> ExamFile:
    student, slot = _my_slot(db, current_user, slot_id)
    _require_room_for_file(db, student, slot)
    system = db.get(SystemSetting, 1)
    content, kind = _read(db, file, FILE_TYPES, "PDF หรือ PPTX",
                          system.max_exam_upload_size_mb if system else EXAM_UPLOAD_DEFAULT_MB)
    document_id = uuid4()
    path = f"exams/{slot.slot_id}/{document_id}{EXTENSION[kind]}"
    row = ExamDocument(document_id=document_id, slot_id=slot.slot_id, file_path=path,
                       file_name=Path(file.filename or "file").name[-255:], uploaded_at=_now())
    _store(path, content, kind)
    try:
        db.rollback()  # read again under the lock
        _require_room_for_file(db, *_my_slot(db, current_user, slot_id, lock=True))
        db.add(row)
        db.commit()
    except Exception:
        db.rollback()
        _remove_quietly(path)
        raise
    return ExamFile(document_id=row.document_id, file_name=row.file_name, uploaded_at=utc(row.uploaded_at))


def _my_document(db: Session, current_user: dict, document_id: UUID,
                 lock: bool = False) -> tuple[Student, ExamDocument, ExamSlot]:
    row = db.get(ExamDocument, document_id)
    if row is None:
        raise not_found()
    student, slot = _my_slot(db, current_user, row.slot_id, lock)
    return student, row, slot


def delete_document(db: Session, current_user: dict, document_id: UUID) -> None:
    student, row, slot = _my_document(db, current_user, document_id, lock=True)
    _require_open_upload(db, student, slot)
    path = row.file_path
    db.delete(row)
    db.commit()
    _remove_quietly(path)


def student_link(db: Session, current_user: dict, document_id: UUID) -> DocumentLink:
    return _link(_my_document(db, current_user, document_id)[1].file_path)


# -- committee and advisor ----------------------------------------------------


def _account_id(db: Session, current_user: dict) -> UUID:
    if normalize_role(current_user.get("role")) == ROLE_STAFF:
        return get_staff_for_user(db, current_user).user_id
    return get_advisor_for_user(db, current_user).user_id


def member_sessions(db: Session, current_user: dict) -> list[MemberSession]:
    user_id = _account_id(db, current_user)
    rows = db.query(ExamSession, ExamCommittee.committee_role).join(
        ExamCommittee, ExamCommittee.exam_session_id == ExamSession.exam_session_id).filter(
        ExamCommittee.user_id == user_id, ExamCommittee.removed_at.is_(None),
        ExamSession.status == "published").order_by(ExamSession.exam_date, ExamSession.start_time)
    return [MemberSession(
        session_id=session.exam_session_id, round_name=session.round.name, round_order=session.round.round_order,
        exam_date=session.exam_date, start_time=session.start_time, end_time=session.end_time,
        room_code=session.room.room_code, building=session.room.building, is_online=session.room.is_online,
        meeting_url=session.room.meeting_url, my_committee_role=role, committee=_committee_names(db, session),
        slots=[MemberSlot(
            slot_id=slot.slot_id, student_code=slot.internship.student.student_id,
            student_name=_name(slot.internship.student), start_time=slot.start_time, end_time=slot.end_time,
            documents=_files(slot)) for slot in _booked(session)],
    ) for session, role in rows]


def member_link(db: Session, current_user: dict, document_id: UUID) -> DocumentLink:
    """(Q26) the committee of the session the file is for."""
    user_id = _account_id(db, current_user)
    found = db.query(ExamDocument.file_path).join(ExamSlot, ExamSlot.slot_id == ExamDocument.slot_id).join(
        ExamSession, ExamSession.exam_session_id == ExamSlot.exam_session_id).join(
        ExamCommittee, ExamCommittee.exam_session_id == ExamSession.exam_session_id).filter(
        ExamDocument.document_id == document_id, ExamSlot.status == "scheduled",
        ExamSession.status == "published", ExamCommittee.user_id == user_id,
        ExamCommittee.removed_at.is_(None)).first()
    if found is None:
        raise not_found()
    return _link(found.file_path)


def advisee_exams(db: Session, current_user: dict) -> list[AdviseeExam]:
    """(Q24) when and where an advisee sits: no files, no link."""
    advisor = get_advisor_for_user(db, current_user)
    mine = db.query(AdvisorStudentAssignment.student_id).filter(
        AdvisorStudentAssignment.advisor_id == advisor.advisor_id, AdvisorStudentAssignment.status == "active")
    placements = db.query(Internship.internship_id).filter(Internship.student_id.in_(mine))
    return [AdviseeExam(
        student_code=slot.internship.student.student_id, student_name=_name(slot.internship.student),
        round_name=slot.session.round.name, round_order=slot.session.round.round_order,
        exam_date=slot.session.exam_date, start_time=slot.start_time, end_time=slot.end_time,
        room_code=slot.session.room.room_code, building=slot.session.room.building,
        is_online=slot.session.room.is_online,
    ) for slot in _published_slots(db, ExamSlot.internship_id.in_(placements))]
