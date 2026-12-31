"""Co-op visits: two rounds per placement, run by the student's assigned advisor (R10, R12, R40).

Access always follows the active advisor assignment, so changing an advisor needs
nothing here. Locks are taken on the placement first, then on the visit.
"""

import logging
from datetime import date, datetime, timezone
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import HTTPException, UploadFile
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.academic_year import current_academic_year
from app.core.identity import get_advisor_for_user, get_mentor_for_user, get_student_for_user
from app.core.round_phase import BANGKOK
from app.models.advisor_assignment import AdvisorStudentAssignment
from app.models.coop_visit import CoopVisit, CoopVisitFile
from app.models.cwie_setting import CwieSetting
from app.models.internship import Internship
from app.models.mentor_assignment import MentorAssignment
from app.models.position import Position
from app.schemas.coop_visit import (
    AdvisorRound,
    AdvisorStudentVisits,
    AdvisorVisit,
    Appointment,
    MentorRound,
    MentorStudentVisits,
    MentorVisit,
    RescheduleRequest,
    SeenAppointment,
    StudentRound,
    StudentVisit,
    StudentVisits,
    VisitChange,
    VisitFile,
    VisitReport,
    VisitSchedule,
    VisitVersion,
    VisitWindows,
)
from app.schemas.student_document import DocumentLink
from app.services.mentor_invitation_service import THAI_MONTHS
from app.services.storage_service import create_signed_download_url, delete_file, upload_file
from app.services.student_document_service import EXTENSION, STUDENT_TYPES, _read
from app.services.week_service import (
    forbidden, not_found, placement_of, refuse, require_note, require_same_version, utc,
)

logger = logging.getLogger(__name__)

ROUNDS = (1, 2)
MAX_FILES = 5  # R40
REPORT_FIELDS = ("findings", "mentor_notes", "student_progress")
Notice = tuple[str, str, list[str]]


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _day(moment: datetime) -> date:
    return utc(moment).astimezone(BANGKOK).date()


def _when(moment: datetime) -> str:
    local = utc(moment).astimezone(BANGKOK)
    return f"{local.day} {THAI_MONTHS[local.month - 1]} {local.year + 543} {local:%H:%M} น."


def _name(person) -> str:
    return f"{person.first_name or ''} {person.last_name or ''}".strip()


def _past(row: CoopVisit) -> bool:
    return utc(row.visit_at) <= _now()


def _outside_placement(moment: datetime, internship: Internship) -> bool:
    day = _day(moment)
    return bool((internship.start_date and day < internship.start_date)
                or (internship.end_date and day > internship.end_date))


def _request_open(row: CoopVisit) -> bool:
    return row.reschedule_requested_at is not None and row.reschedule_answered_at is None


def _waiting(row: CoopVisit, internship: Internship) -> bool:
    """"Waiting for a new date" is worked out, never stored."""
    return (row.status == "scheduled" and row.submitted_at is None
            and (_request_open(row) or _outside_placement(row.visit_at, internship)))


def _asked(db: Session, row: CoopVisit) -> bool:
    """One request per round; a cancelled appointment still counts."""
    return db.query(CoopVisit.visit_id).filter(
        CoopVisit.internship_id == row.internship_id, CoopVisit.round_no == row.round_no,
        CoopVisit.reschedule_requested_at.isnot(None)).first() is not None


def _advisor_assignment(db: Session, student_id: int) -> AdvisorStudentAssignment | None:
    return db.query(AdvisorStudentAssignment).filter(
        AdvisorStudentAssignment.student_id == student_id, AdvisorStudentAssignment.status == "active").first()


def _window(setting: CwieSetting | None, round_no: int) -> tuple[date | None, date | None]:
    if setting is None:
        return None, None
    return (getattr(setting, f"visit_round{round_no}_starts_on"),
            getattr(setting, f"visit_round{round_no}_ends_on"))


def _setting_of(db: Session, academic_year_id: UUID) -> CwieSetting | None:
    return db.query(CwieSetting).filter(CwieSetting.academic_year_id == academic_year_id).first()


# -- shapes -------------------------------------------------------------------


def _appointed(row: CoopVisit, internship: Internship) -> dict:
    return dict(visit_id=row.visit_id, round_no=row.round_no, status=row.status, visit_at=utc(row.visit_at),
                location=row.location, waiting_new_date=_waiting(row, internship))


def _answered(row: CoopVisit) -> dict:
    return dict(acknowledged_at=utc(row.acknowledged_at), reschedule_reason=row.reschedule_reason,
                reschedule_requested_at=utc(row.reschedule_requested_at),
                reschedule_answered_at=utc(row.reschedule_answered_at))


def _advisor_visit(row: CoopVisit, internship: Internship) -> AdvisorVisit:
    return AdvisorVisit(
        **_appointed(row, internship), **_answered(row),
        outside_window_reason=row.outside_window_reason, findings=row.findings, mentor_notes=row.mentor_notes,
        student_progress=row.student_progress, submitted_at=utc(row.submitted_at),
        author_name=_name(row.report_author) if row.report_author else None,
        files=[VisitFile(file_id=item.file_id, file_name=item.file_name) for item in row.files],
        updated_at=utc(row.updated_at),
    )


def _student_visit(db: Session, row: CoopVisit, internship: Internship) -> StudentVisit:
    return StudentVisit(
        **_appointed(row, internship), **_answered(row), locked=row.submitted_at is not None,
        can_request=(row.status == "scheduled" and row.submitted_at is None and internship.status == "placed"
                     and not _past(row) and not _asked(db, row)),
    )


# -- reading ------------------------------------------------------------------


def _placements(db: Session, *where) -> list[Internship]:
    """Each student's latest placement that was not cancelled."""
    rows = (
        db.query(Internship)
        .options(joinedload(Internship.student), joinedload(Internship.position).joinedload(Position.company))
        .filter(Internship.status != "cancelled", *where)
        .order_by(Internship.placed_at.desc())
        .all()
    )
    latest: dict[int, Internship] = {}
    for row in rows:
        latest.setdefault(row.student_id, row)
    return sorted(latest.values(), key=lambda row: row.student.student_id or "")


def _visits(db: Session, internship_ids: list[UUID]) -> dict[tuple[UUID, int], CoopVisit]:
    rows = (
        db.query(CoopVisit)
        .options(joinedload(CoopVisit.report_author), selectinload(CoopVisit.files))
        .filter(CoopVisit.internship_id.in_(internship_ids), CoopVisit.status != "cancelled")
        .all()
    )
    return {(row.internship_id, row.round_no): row for row in rows}


def _complete(visits: dict, internship_id: UUID) -> bool:
    return all(getattr(visits.get((internship_id, number)), "status", None) == "completed" for number in ROUNDS)


def _placed_fields(internship: Internship, visits: dict) -> dict:
    company = internship.position.company if internship.position is not None else None
    return dict(
        internship_id=internship.internship_id, student_id=internship.student_id,
        student_code=internship.student.student_id, student_name=_name(internship.student),
        company_name=company.company_name if company is not None else "",
        start_date=internship.start_date, end_date=internship.end_date,
        complete=_complete(visits, internship.internship_id),
    )


def _advisor_name(db: Session, student_id: int) -> str | None:
    assignment = _advisor_assignment(db, student_id)
    return _name(assignment.advisor) if assignment else None


def _staff_side(db: Session, *where) -> list[AdvisorStudentVisits]:
    placements = _placements(db, *where)
    visits = _visits(db, [row.internship_id for row in placements])
    settings = {year: _setting_of(db, year) for year in {row.student.academic_year_id for row in placements}}
    result = []
    for internship in placements:
        student = internship.student
        rounds = []
        for number in ROUNDS:
            first, last = _window(settings[student.academic_year_id], number)
            row = visits.get((internship.internship_id, number))
            rounds.append(AdvisorRound(round_no=number, window_starts_on=first, window_ends_on=last,
                                       visit=_advisor_visit(row, internship) if row else None))
        account = student.user
        result.append(AdvisorStudentVisits(
            **_placed_fields(internship, visits), writable=internship.status == "placed",
            advisor_name=_advisor_name(db, student.id),
            student_email=account.email if account else student.email,
            student_phone=account.phone if account else None, rounds=rounds,
        ))
    return result


def _assigned_to(db: Session, advisor_id: UUID):
    return db.query(AdvisorStudentAssignment.student_id).filter(
        AdvisorStudentAssignment.advisor_id == advisor_id, AdvisorStudentAssignment.status == "active")


def list_for_advisor(db: Session, current_user: dict) -> list[AdvisorStudentVisits]:
    advisor = get_advisor_for_user(db, current_user)
    return _staff_side(db, Internship.student_id.in_(_assigned_to(db, advisor.advisor_id)))


def list_for_staff(db: Session) -> list[AdvisorStudentVisits]:
    return _staff_side(db)


def visits_of(db: Session, internship_id: UUID) -> list[AdvisorVisit]:
    """One placement's visits for department staff."""
    internship = db.get(Internship, internship_id)
    visits = _visits(db, [internship_id])
    return [_advisor_visit(visits[key], internship) for key in sorted(visits, key=lambda key: key[1])]


def my_visits(db: Session, current_user: dict) -> StudentVisits:
    student = get_student_for_user(db, current_user)
    internship = placement_of(db, student.id)
    if internship is None:
        return StudentVisits()
    visits = _visits(db, [internship.internship_id])
    assignment = _advisor_assignment(db, student.id)
    advisor = assignment.advisor if assignment else None
    rounds = []
    for number in ROUNDS:
        row = visits.get((internship.internship_id, number))
        rounds.append(StudentRound(round_no=number, visit=_student_visit(db, row, internship) if row else None))
    return StudentVisits(
        advisor_name=_name(advisor) if advisor else None,
        advisor_email=advisor.user.email if advisor and advisor.user else None,
        complete=_complete(visits, internship.internship_id), rounds=rounds,
    )


def list_for_mentor(db: Session, current_user: dict) -> list[MentorStudentVisits]:
    mentor = get_mentor_for_user(db, current_user)
    mine = db.query(MentorAssignment.internship_id).filter(
        MentorAssignment.mentor_id == mentor.mentor_id, MentorAssignment.status == "active")
    placements = _placements(db, Internship.internship_id.in_(mine))
    visits = _visits(db, [row.internship_id for row in placements])
    result = []
    for internship in placements:
        rounds = []
        for number in ROUNDS:
            row = visits.get((internship.internship_id, number))
            rounds.append(MentorRound(
                round_no=number, visit=MentorVisit(**_appointed(row, internship)) if row else None))
        result.append(MentorStudentVisits(
            **_placed_fields(internship, visits), advisor_name=_advisor_name(db, internship.student_id),
            rounds=rounds))
    return result


# -- e-mail (R11, R40) --------------------------------------------------------


def _appointment_notices(db: Session, internship: Internship, row: CoopVisit, subject: str) -> list[Notice]:
    """The student and the current mentor; nothing about a time that has passed."""
    if _past(row):
        return []
    student = internship.student
    head = f"{internship.position.company.company_name} · นิเทศรอบ {row.round_no}"
    people = [(student.user.email if student.user else student.email, student.first_name, head)]
    assignment = db.query(MentorAssignment).filter(
        MentorAssignment.internship_id == internship.internship_id, MentorAssignment.status == "active").first()
    if assignment is not None and assignment.mentor.user is not None:
        people.append((assignment.mentor.user.email, assignment.mentor.first_name, f"{head} · {_name(student)}"))
    facts = [f"วันเวลา: {_when(row.visit_at)}", f"สถานที่/ลิงก์: {row.location}"]
    return [(email, f"{subject} - CIS CWIE Hub", [f"สวัสดี {first}", title, *facts])
            for email, first, title in people if email]


def _request_notices(db: Session, internship: Internship, row: CoopVisit) -> list[Notice]:
    assignment = _advisor_assignment(db, internship.student_id)
    if assignment is None or assignment.advisor.user is None:
        return []
    student = internship.student
    return [(assignment.advisor.user.email, "นักศึกษาขอเลื่อนนัดนิเทศ - CIS CWIE Hub", [
        f"สวัสดี {assignment.advisor.first_name}",
        f"{_name(student)} ({student.student_id}) · นิเทศรอบ {row.round_no}",
        f"นัดเดิม: {_when(row.visit_at)} · {row.location}",
        f"เหตุผล: {row.reschedule_reason}",
    ])]


# -- guards -------------------------------------------------------------------


def _commit(db: Session, row: CoopVisit) -> None:
    # Set here, not by the database: it is the version the advisor has to match.
    row.updated_at = _now()
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise refuse("changed", "ข้อมูลถูกแก้จากที่อื่น กรุณาโหลดใหม่") from None
    db.refresh(row)


def _lock_placement(db: Session, internship_id: UUID) -> Internship:
    internship = db.query(Internship).filter(Internship.internship_id == internship_id).with_for_update().first()
    if internship is None:
        raise not_found()
    return internship


def _lock_visit(db: Session, visit_id: UUID) -> tuple[Internship, CoopVisit]:
    found = db.query(CoopVisit.internship_id).filter(CoopVisit.visit_id == visit_id).first()
    if found is None:
        raise not_found()
    internship = _lock_placement(db, found.internship_id)
    row = db.query(CoopVisit).filter(CoopVisit.visit_id == visit_id).with_for_update().first()
    if row is None:
        raise not_found()
    return internship, row


def _advised(db: Session, current_user: dict, internship: Internship):
    advisor = get_advisor_for_user(db, current_user)
    assignment = _advisor_assignment(db, internship.student_id)
    if assignment is None or assignment.advisor_id != advisor.advisor_id:
        raise forbidden()
    return advisor


def _appointable(internship: Internship) -> None:
    if internship.status != "placed":
        raise refuse("read_only", "การฝึกจบแล้ว แก้นัดนิเทศไม่ได้")


def _open_appointment(row: CoopVisit) -> None:
    """A visit whose report was ever sent has happened: its date is fixed."""
    if row.status == "cancelled" or row.submitted_at is not None:
        raise refuse("locked", "นิเทศรอบนี้เสร็จหรือยกเลิกแล้ว แก้นัดไม่ได้")


def _open_report(row: CoopVisit) -> None:
    if row.status != "scheduled":
        raise refuse("locked", "ส่งรายงานแล้วหรือยกเลิกนัดแล้ว แก้ไขไม่ได้")


def _other_round(db: Session, internship_id: UUID, round_no: int) -> CoopVisit | None:
    return db.query(CoopVisit).filter(
        CoopVisit.internship_id == internship_id, CoopVisit.round_no != round_no,
        CoopVisit.status != "cancelled").first()


def _check(db: Session, internship: Internship, round_no: int, data: Appointment, reason: str | None) -> str | None:
    """Inside the placement, round 2 after round 1, and a reason when outside the round window (R40).

    Returns the reason to keep: none when the date is inside the window.
    """
    if _outside_placement(data.visit_at, internship):
        raise refuse("outside_placement", "วันนัดต้องอยู่ในช่วงฝึก", 422)
    other = _other_round(db, internship.internship_id, round_no)
    if round_no == 2 and other is None:
        raise refuse("round_order", "นัดรอบที่ 1 ก่อน")
    if other is not None:
        first, second = utc(other.visit_at), data.visit_at
        if round_no == 1:
            first, second = second, first
        if second <= first:
            raise refuse("round_order", "รอบที่ 2 ต้องอยู่หลังรอบที่ 1")
    opens, closes = _window(_setting_of(db, internship.student.academic_year_id), round_no)
    if opens is None or opens <= _day(data.visit_at) <= closes:
        return None
    if not reason:
        raise refuse("outside_window", "วันนัดอยู่นอกช่วงของรอบนี้ กรุณาระบุเหตุผล", 422)
    return reason


# -- advisor ------------------------------------------------------------------


def schedule(db: Session, current_user: dict, internship_id: UUID, data: VisitSchedule):
    internship = _lock_placement(db, internship_id)
    _advised(db, current_user, internship)
    _appointable(internship)
    taken = db.query(CoopVisit.visit_id).filter(
        CoopVisit.internship_id == internship_id, CoopVisit.round_no == data.round_no,
        CoopVisit.status != "cancelled").first()
    if taken is not None:
        raise refuse("already_scheduled", "รอบนี้นัดไว้แล้ว")
    row = CoopVisit(
        visit_id=uuid4(), internship_id=internship_id, round_no=data.round_no, status="scheduled",
        visit_at=data.visit_at.astimezone(timezone.utc), location=data.location,
        outside_window_reason=_check(db, internship, data.round_no, data, data.outside_window_reason),
    )
    db.add(row)
    _commit(db, row)
    return _advisor_visit(row, internship), _appointment_notices(db, internship, row, "นัดนิเทศสหกิจศึกษา")


def _advisor_locked(db: Session, current_user: dict, visit_id: UUID):
    internship, row = _lock_visit(db, visit_id)
    advisor = _advised(db, current_user, internship)
    return advisor, internship, row


def _advisor_appointment(db: Session, current_user: dict, visit_id: UUID, data: VisitVersion):
    """The advisor's own visit, still open to date changes, as they last saw it."""
    _, internship, row = _advisor_locked(db, current_user, visit_id)
    _appointable(internship)
    _open_appointment(row)
    require_same_version(row, data.updated_at)
    return internship, row


def change(db: Session, current_user: dict, visit_id: UUID, data: VisitChange):
    internship, row = _advisor_appointment(db, current_user, visit_id, data)
    same_time = utc(row.visit_at) == data.visit_at
    reason = data.outside_window_reason or (row.outside_window_reason if same_time else None)
    reason = _check(db, internship, row.round_no, data, reason)
    moved = not same_time or row.location != data.location
    old = {"visit_at": utc(row.visit_at).isoformat(), "location": row.location}
    if moved:
        row.visit_at, row.location = data.visit_at.astimezone(timezone.utc), data.location
        row.acknowledged_at = None
    if not same_time and _request_open(row):
        row.reschedule_answered_at = _now()
    row.outside_window_reason = reason
    _commit(db, row)
    notices = _appointment_notices(db, internship, row, "เลื่อนนัดนิเทศสหกิจศึกษา") if moved else []
    return _advisor_visit(row, internship), notices, old


def cancel(db: Session, current_user: dict, visit_id: UUID, data: VisitVersion, reason: str):
    internship, row = _advisor_appointment(db, current_user, visit_id, data)
    reason = require_note(reason)
    if row.round_no == 1 and _other_round(db, row.internship_id, 1) is not None:
        raise refuse("round_order", "ยกเลิกรอบที่ 2 ก่อน")
    row.status, row.cancel_reason = "cancelled", reason
    _commit(db, row)
    return (_advisor_visit(row, internship),
            _appointment_notices(db, internship, row, "ยกเลิกนัดนิเทศสหกิจศึกษา"), reason)


def keep_date(db: Session, current_user: dict, visit_id: UUID, data: VisitVersion) -> AdvisorVisit:
    internship, row = _advisor_appointment(db, current_user, visit_id, data)
    if not _request_open(row):
        raise refuse("no_request", "ไม่มีคำขอเลื่อนที่รอคำตอบ")
    row.reschedule_answered_at = _now()
    _commit(db, row)
    return _advisor_visit(row, internship)


def save_report(db: Session, current_user: dict, visit_id: UUID, data: VisitReport, send: bool):
    """Returns the visit, whether staff had reopened it, and which fields changed."""
    advisor, internship, row = _advisor_locked(db, current_user, visit_id)
    _open_report(row)
    if send and not _past(row):
        raise refuse("too_early", "ส่งรายงานได้หลังถึงเวลานัด")
    if send and not (data.findings and data.student_progress):
        raise refuse("incomplete", "กรอกสิ่งที่พบและความก้าวหน้าของนักศึกษาก่อนส่ง", 422)
    reopened = row.submitted_at is not None
    changed = [name for name in REPORT_FIELDS if getattr(row, name) != getattr(data, name)]
    for name in changed:
        setattr(row, name, getattr(data, name))
    if send:
        row.status = "completed"
        row.submitted_at = row.submitted_at or _now()
        row.report_author_id = row.report_author_id or advisor.advisor_id
        if _request_open(row):
            row.reschedule_answered_at = _now()
    _commit(db, row)
    return _advisor_visit(row, internship), reopened, changed


def _remove_quietly(path: str) -> None:
    try:
        delete_file(path)
    except Exception as error:
        logger.error("Unable to remove an unused file: %s", type(error).__name__)


def add_file(db: Session, current_user: dict, visit_id: UUID, file: UploadFile) -> tuple[VisitFile, bool]:
    _, _, row = _advisor_locked(db, current_user, visit_id)
    _open_report(row)
    if len(row.files) >= MAX_FILES:
        raise refuse("too_many_files", f"แนบได้ไม่เกิน {MAX_FILES} ไฟล์")
    content, kind = _read(db, file, STUDENT_TYPES, "PDF, JPG หรือ PNG")
    # A server-made name: the sender's file name never reaches Storage.
    path = f"visit-reports/{row.internship_id}/{row.visit_id}/{uuid4().hex}{EXTENSION[kind]}"
    try:
        upload_file(path, content, kind, upsert=False)
    except Exception as error:
        logger.error("Visit report upload failed: %s", type(error).__name__)
        raise HTTPException(status_code=502, detail="Unable to store the file") from None
    item = CoopVisitFile(file_id=uuid4(), visit_id=row.visit_id, file_path=path,
                         file_name=Path(file.filename or "").name[-255:], uploaded_at=_now())
    result, reopened = VisitFile(file_id=item.file_id, file_name=item.file_name), row.submitted_at is not None
    db.add(item)
    try:
        db.commit()
    except Exception:
        db.rollback()
        _remove_quietly(path)
        raise
    return result, reopened


def remove_file(db: Session, current_user: dict, visit_id: UUID, file_id: UUID) -> bool:
    """Returns whether staff had reopened the report."""
    _, _, row = _advisor_locked(db, current_user, visit_id)
    _open_report(row)
    item = db.get(CoopVisitFile, file_id)
    if item is None or item.visit_id != row.visit_id:
        raise not_found()
    path, reopened = item.file_path, row.submitted_at is not None
    db.delete(item)
    db.commit()
    _remove_quietly(path)
    return reopened


def _link(path: str) -> DocumentLink:
    try:
        return DocumentLink(download_url=create_signed_download_url(path))
    except Exception as error:
        logger.error("Unable to sign a download: %s", type(error).__name__)
        raise HTTPException(status_code=502, detail="Unable to open the file") from None


def _file_of(db: Session, file_id: UUID) -> tuple[CoopVisitFile, Internship]:
    item = db.get(CoopVisitFile, file_id)
    if item is None:
        raise not_found()
    visit = db.get(CoopVisit, item.visit_id)
    return item, db.get(Internship, visit.internship_id)


def advisor_file(db: Session, current_user: dict, file_id: UUID) -> DocumentLink:
    item, internship = _file_of(db, file_id)
    _advised(db, current_user, internship)
    return _link(item.file_path)


def staff_file(db: Session, file_id: UUID) -> DocumentLink:
    item, _ = _file_of(db, file_id)
    return _link(item.file_path)


# -- student ------------------------------------------------------------------


def _student_appointment(db: Session, current_user: dict, visit_id: UUID, seen: SeenAppointment):
    """The student's own visit, still the date and place they were looking at."""
    student = get_student_for_user(db, current_user)
    internship = placement_of(db, student.id)
    if internship is None or db.query(CoopVisit.visit_id).filter(
            CoopVisit.visit_id == visit_id, CoopVisit.internship_id == internship.internship_id).first() is None:
        raise not_found()
    internship, row = _lock_visit(db, visit_id)
    _appointable(internship)
    _open_appointment(row)
    if utc(row.visit_at) != seen.visit_at or row.location != seen.location:
        raise refuse("changed", "นัดถูกเปลี่ยนหลังจากที่เปิดดู กรุณาโหลดใหม่")
    return internship, row


def acknowledge(db: Session, current_user: dict, visit_id: UUID, data: SeenAppointment) -> tuple[StudentVisit, bool]:
    internship, row = _student_appointment(db, current_user, visit_id, data)
    first_time = row.acknowledged_at is None
    if first_time:
        row.acknowledged_at = _now()
        _commit(db, row)
    return _student_visit(db, row, internship), first_time


def request_reschedule(db: Session, current_user: dict, visit_id: UUID, data: RescheduleRequest):
    internship, row = _student_appointment(db, current_user, visit_id, data)
    reason = require_note(data.reason)
    if _past(row):
        raise refuse("too_late", "ถึงเวลานัดแล้ว ขอเลื่อนไม่ได้")
    if _asked(db, row):
        raise refuse("already_requested", "รอบนี้ขอเลื่อนได้ครั้งเดียว")
    row.reschedule_reason, row.reschedule_requested_at = reason, _now()
    _commit(db, row)
    return _student_visit(db, row, internship), _request_notices(db, internship, row)


# -- staff and the placement --------------------------------------------------


def reopen(db: Session, visit_id: UUID, reason: str) -> tuple[AdvisorVisit, str]:
    internship, row = _lock_visit(db, visit_id)
    if row.status != "completed":
        raise refuse("not_completed", "เปิดแก้ได้เฉพาะรายงานที่ส่งแล้ว")
    reason = require_note(reason)
    row.status = "scheduled"
    _commit(db, row)
    return _advisor_visit(row, internship), reason


def cancel_open_visits(db: Session, internship_id: UUID, reason: str) -> None:
    """A cancelled placement has nothing left to visit; the caller commits (R40)."""
    for row in db.query(CoopVisit).filter(
            CoopVisit.internship_id == internship_id, CoopVisit.status == "scheduled").with_for_update():
        row.status, row.cancel_reason, row.updated_at = "cancelled", reason, _now()


def _current_setting(db: Session):
    year = current_academic_year(db)
    if year is None:
        raise refuse("no_current_year", "ยังไม่ได้ตั้งรอบปีการศึกษาปัจจุบัน", 404)
    return year, _setting_of(db, year.year_id)


def _windows_of(setting: CwieSetting | None) -> VisitWindows:
    values = {}
    for number in ROUNDS:
        values[f"round{number}_starts_on"], values[f"round{number}_ends_on"] = _window(setting, number)
    return VisitWindows(**values)


def get_windows(db: Session) -> VisitWindows:
    return _windows_of(_current_setting(db)[1])


def set_windows(db: Session, data: VisitWindows) -> tuple[VisitWindows, dict]:
    year, setting = _current_setting(db)
    old = _windows_of(setting).model_dump(mode="json")
    if setting is None:
        setting = CwieSetting(academic_year_id=year.year_id)
        db.add(setting)
    for name, value in data.model_dump().items():
        setattr(setting, f"visit_{name}", value)
    db.commit()
    return data, {"old": old, "new": data.model_dump(mode="json")}
