import logging
from datetime import date, datetime, timedelta, timezone
from uuid import UUID, uuid4

from fastapi import HTTPException, status
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.config import settings
from app.core.academic_year import current_academic_year
from app.core.round_phase import BANGKOK
from app.models.advisor_assignment import AdvisorStudentAssignment
from app.models.company import Company
from app.models.application import OPEN_APPLICATION_STATUSES, StudentApplication
from app.models.company_proposal import CompanyProposal
from app.models.cwie_setting import CwieSetting
from app.models.internship import Internship
from app.models.position import Position
from app.models.staff import Staff
from app.models.student import Student
from app.models.user import User
from app.models.weekly_period import WeeklyPeriod
from app.services.coop_visit_service import cancel_open_visits
from app.services.exam_service import cancel_open_slots
from app.services.mentor_invitation_service import end_mentoring
from app.services.position_capacity import not_cancelled, occupies_a_place, placed_count, places_taken
from app.services.public_service import position_open_to, visible_company
from app.services.student_document_service import discard_resume, document_gap, keep_resume
from app.services.week_service import replan
from app.services.weekly_periods import plan_weeks
from app.core.identity import (
    get_advisor_for_user as resolve_advisor_for_user,
    get_staff_for_user as resolve_staff_for_user,
    get_student_for_user as resolve_student_for_user,
)
from app.schemas.application import (
    AdvisorApplicationItem,
    ApplicationCreate,
    ApplicationResponse,
    ApplicationSettings,
    InterviewScheduleRequest,
    MatchingResponse,
    StaffApplicationResponse,
    StaffApplicationListResponse,
)

logger = logging.getLogger(__name__)

# R7 and R32: the statuses an application may hold for it to move to the key.
TRANSITIONS = {
    "interview_passed": ("pending_review",),
    "interview_rejected": ("pending_review",),
    "placement_offered": ("interview_passed",),
    "placement_rejected": ("interview_passed", "placement_offered"),
    "declined": ("interview_passed", "placement_offered"),
    "withdrawn": ("pending_review",),
    "confirmed": ("placement_offered",),
}
# R32: the one step staff may undo, and where it goes.
STEP_BACK = {
    "interview_passed": "pending_review",
    "interview_rejected": "pending_review",
    "placement_offered": "interview_passed",
    "placement_rejected": "interview_passed",
}
# No second try at the same position after these, unless it was only full (R7).
NO_REAPPLY_STATUSES = ("interview_rejected", "placement_rejected", "declined")

# The student's wording, as in the UI guide.
STATUS_TEXT = {
    "pending_review": "รอผลการสัมภาษณ์",
    "interview_passed": "ผ่านสัมภาษณ์ รอบริษัทเลือก",
    "interview_rejected": "ไม่ผ่านสัมภาษณ์",
    "placement_offered": "ผ่าน · รอยืนยันที่ฝึก",
    "placement_rejected": "ไม่ผ่าน",
}
THAI_MONTHS = ("ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.")

# recipient, subject, lines
Notice = tuple[str, str, list[str]]


def _get_student_for_user(db: Session, current_user: dict) -> Student:
    return resolve_student_for_user(db, current_user)


def _get_staff_for_user(db: Session, current_user: dict) -> Staff:
    return resolve_staff_for_user(db, current_user)


def _refuse(code: str, message: str, status_code: int = status.HTTP_409_CONFLICT) -> HTTPException:
    return HTTPException(status_code=status_code, detail={"code": code, "message": message})


def _get_locked_application(db: Session, application_id: UUID, with_position: bool = False) -> StudentApplication:
    """Lock the student, then the position, then the application: one order for every writer."""
    application_identity = db.query(
        StudentApplication.application_id,
        StudentApplication.student_id,
        StudentApplication.position_id,
    ).filter(
        StudentApplication.application_id == application_id
    ).first()
    if application_identity is None:
        raise HTTPException(status_code=404, detail="Application not found")

    db.query(Student).filter(
        Student.id == application_identity.student_id
    ).with_for_update().one()
    if with_position:
        db.query(Position).filter(
            Position.position_id == application_identity.position_id
        ).with_for_update().one()

    return db.query(StudentApplication).filter(
        StudentApplication.application_id == application_id
    ).with_for_update().one()


def _move(application: StudentApplication, new_status: str) -> None:
    if application.status not in TRANSITIONS[new_status]:
        raise _refuse("wrong_status", "ใบสมัครอยู่ในสถานะที่ทำรายการนี้ไม่ได้")
    application.status = new_status


def _record_staff(application: StudentApplication, staff: Staff) -> None:
    application.outcome_recorded_by_role = "staff"
    application.outcome_recorded_by = staff.staff_id
    application.outcome_recorded_at = datetime.now(timezone.utc)


def _current_internship(db: Session, student_id: int) -> Internship | None:
    return db.query(Internship).filter(Internship.student_id == student_id, not_cancelled()).first()


def _has_internship(db: Session, student_id: int) -> bool:
    return _current_internship(db, student_id) is not None


def _confirmed_places(db: Session, position_id: UUID) -> int:
    return db.query(placed_count()).filter(Internship.position_id == position_id, occupies_a_place()).scalar()


def _company_can_take(db: Session, position: Position, message: str) -> None:
    company = db.get(Company, position.company_id)
    if company is None or not company.is_active or company.status == "blocked":
        raise _refuse("company_unavailable", message)


def _commit_application(db: Session, application: StudentApplication) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _refuse("already_open", "มีใบสมัครตำแหน่งนี้ที่ยังดำเนินการอยู่แล้ว")
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Unable to update application")
    db.refresh(application)


def _save_placement(db: Session, write) -> None:
    """Only a second placement for the student is a refusal; anything else is a fault."""
    try:
        write()
    except IntegrityError as error:
        db.rollback()
        constraint = getattr(getattr(error.orig, "diag", None), "constraint_name", None)
        if constraint == "uq_internships_one_active_per_student":
            raise _refuse("has_internship", "คุณมีที่ฝึกแล้ว")
        logger.exception("Unable to save a placement")
        raise HTTPException(status_code=500, detail="Unable to confirm the placement")


def _thai_datetime(moment: datetime) -> str:
    local = _aware(moment).astimezone(BANGKOK)
    return f"{local.day} {THAI_MONTHS[local.month - 1]} {local.year + 543} {local:%H:%M} น."


def _aware(moment: datetime) -> datetime:
    # timestamptz comes back aware from Postgres; SQLite (tests) drops the zone.
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


def _notice(db: Session, application: StudentApplication, subject: str, *lines: str) -> Notice | None:
    """The e-mail for the student's own account (R11)."""
    student = application.student
    account = db.get(User, student.user_id) if student.user_id else None
    recipient = account.email if account else student.email
    if not recipient:
        return None
    position = application.position
    head = f"{position.company.company_name} · {position.position_name}"
    return (recipient, f"{subject} - CIS CWIE Hub", [f"สวัสดี {student.first_name}", head, *lines])


def _status_text(application: StudentApplication) -> str:
    if application.status == "pending_review" and application.interview_at is None:
        return "รอนัดสัมภาษณ์"
    return STATUS_TEXT[application.status]


def _result_notice(db: Session, application: StudentApplication) -> Notice | None:
    return _notice(db, application, "ผลการสมัครสหกิจศึกษา", f"ผล: {STATUS_TEXT[application.status]}")


def create_application(
    db: Session,
    current_user: dict,
    data: ApplicationCreate,
    resume: bytes | None = None,
) -> ApplicationResponse:
    student = _get_student_for_user(db, current_user)
    db.query(Student).filter(Student.id == student.id).with_for_update().one()

    # A position the student is not shown cannot be applied to by its ID either.
    position = db.query(Position).join(
        Company, Position.company_id == Company.company_id
    ).filter(
        Position.position_id == data.position_id,
        *visible_company(),
        position_open_to(student.id),
    ).with_for_update(of=Position).first()
    if position is None:
        raise HTTPException(status_code=404, detail="Position not found")
    today = datetime.now(BANGKOK).date()
    if position.status != "open" or (position.application_deadline and position.application_deadline < today):
        raise _refuse("closed", "ตำแหน่งนี้ปิดรับสมัครแล้ว")
    if _has_internship(db, student.id):
        raise _refuse("has_internship", "คุณมีที่ฝึกแล้ว")
    if position.capacity is not None and _confirmed_places(db, position.position_id) >= position.capacity:
        raise _refuse("position_full", "ตำแหน่งรับครบแล้ว")

    mine = db.query(StudentApplication).filter(StudentApplication.student_id == student.id)
    here = mine.filter(StudentApplication.position_id == position.position_id)
    if here.filter(StudentApplication.status.in_(OPEN_APPLICATION_STATUSES)).first():
        raise _refuse("already_open", "มีใบสมัครตำแหน่งนี้ที่ยังดำเนินการอยู่แล้ว")
    if here.filter(
        StudentApplication.status.in_(NO_REAPPLY_STATUSES),
        or_(StudentApplication.closed_reason.is_(None), StudentApplication.closed_reason != "position_full"),
    ).first():
        raise _refuse("applied_before", "สมัครตำแหน่งนี้อีกไม่ได้")
    limit = db.query(CwieSetting.max_concurrent_applications).filter(
        CwieSetting.academic_year_id == student.academic_year_id
    ).scalar()
    if limit is not None and mine.filter(StudentApplication.status.in_(OPEN_APPLICATION_STATUSES)).count() >= limit:
        raise _refuse("limit_reached", f"สมัครพร้อมกันได้ไม่เกิน {limit} ใบ")

    application = StudentApplication(
        application_id=uuid4(),
        student_id=student.id,
        position_id=position.position_id,
        status="pending_review",
    )
    # ponytail: stored while the rows stay locked, so a refusal never leaves a file.
    # Move it before the locks if applying to one position ever queues up.
    if resume is not None or data.use_profile_resume:
        application.resume_path = keep_resume(db, student.id, application.application_id, resume)
    path = application.resume_path
    db.add(application)
    try:
        _commit_application(db, application)
    except Exception:
        if path:
            discard_resume(path)
        raise
    return _to_application_response(application)


def get_my_matching(db: Session, current_user: dict) -> MatchingResponse:
    student = _get_student_for_user(db, current_user)
    history = db.query(StudentApplication).options(
        joinedload(StudentApplication.position).joinedload(Position.company),
    ).filter(
        StudentApplication.student_id == student.id
    ).order_by(StudentApplication.applied_at.desc()).all()
    internship = _current_internship(db, student.id)
    items = [_to_application_response(item) for item in history]
    documents_set_up, missing_documents = document_gap(db, student.id)
    return MatchingResponse(
        active_applications=[item for item in items if item.status in OPEN_APPLICATION_STATUSES],
        internship=internship,
        application_history=items,
        confirm_enabled=settings.PLACEMENT_CONFIRM_ENABLED,
        documents_set_up=documents_set_up,
        missing_documents=missing_documents,
    )


def _move_own(db: Session, current_user: dict, application_id: UUID, new_status: str) -> ApplicationResponse:
    student = _get_student_for_user(db, current_user)
    # Another student's application reads as missing.
    mine = db.query(StudentApplication.application_id).filter(
        StudentApplication.application_id == application_id, StudentApplication.student_id == student.id
    ).first()
    if mine is None:
        raise HTTPException(status_code=404, detail="Application not found")
    application = _get_locked_application(db, application_id)
    _move(application, new_status)
    _commit_application(db, application)
    return _to_application_response(application)


def withdraw_application(db: Session, current_user: dict, application_id: UUID) -> ApplicationResponse:
    return _move_own(db, current_user, application_id, "withdrawn")


def decline_application(db: Session, current_user: dict, application_id: UUID) -> ApplicationResponse:
    return _move_own(db, current_user, application_id, "declined")


def _require_documents(db: Session, student_id: int) -> None:
    set_up, missing = document_gap(db, student_id)
    if not set_up:
        raise _refuse("documents_not_set", "ภาควิชายังไม่ได้กำหนดเอกสารก่อนฝึก จึงยังยืนยันไม่ได้")
    if missing:
        refusal = _refuse("documents_missing", "ยังยืนยันไม่ได้ เอกสารที่ยังไม่อนุมัติ: " + ", ".join(missing))
        refusal.detail["missing"] = missing
        raise refusal


def confirm_placement(db: Session, current_user: dict, application_id: UUID) -> tuple[ApplicationResponse, list[Notice]]:
    """The student takes the offer: internship, weeks and every knock-on in one commit (R7, R10)."""
    if not settings.PLACEMENT_CONFIRM_ENABLED:
        raise _refuse("confirm_closed", "ภาควิชายังไม่เปิดให้ยืนยันที่ฝึกในระบบ")
    student = _get_student_for_user(db, current_user)
    mine = db.query(StudentApplication.position_id).filter(
        StudentApplication.application_id == application_id, StudentApplication.student_id == student.id
    ).first()
    if mine is None:
        raise HTTPException(status_code=404, detail="Application not found")

    db.query(Student).filter(Student.id == student.id).with_for_update().one()
    position = db.query(Position).filter(Position.position_id == mine.position_id).with_for_update().one()
    # Every application this may change, locked in one order so two confirmations cannot deadlock.
    rows = db.query(StudentApplication).filter(
        or_(StudentApplication.student_id == student.id, StudentApplication.position_id == position.position_id),
        StudentApplication.status.in_(OPEN_APPLICATION_STATUSES),
    ).order_by(StudentApplication.application_id).with_for_update().populate_existing().all()

    application = next((row for row in rows if row.application_id == application_id), None)
    if application is None:
        raise _refuse("wrong_status", "ใบสมัครอยู่ในสถานะที่ทำรายการนี้ไม่ได้")
    _move(application, "confirmed")
    # Under the student's lock, which a review takes too.
    _require_documents(db, student.id)
    if _has_internship(db, student.id):
        raise _refuse("has_internship", "คุณมีที่ฝึกแล้ว")
    if application.start_date is None or application.end_date is None:
        raise _refuse("dates_missing", "ใบสมัครยังไม่มีวันเริ่มและวันสิ้นสุด ติดต่อเจ้าหน้าที่ภาควิชา")
    if application.start_date < datetime.now(BANGKOK).date():
        raise _refuse("start_passed", "เลยวันเริ่มฝึกแล้ว ติดต่อเจ้าหน้าที่ภาควิชาให้แก้วันก่อน")
    _company_can_take(db, position, "บริษัทถูกระงับหรือปิดใช้ ยืนยันไม่ได้ ติดต่อเจ้าหน้าที่ภาควิชา")
    taken = _confirmed_places(db, position.position_id)
    if position.capacity is not None and taken >= position.capacity:
        raise _refuse("position_full", "ตำแหน่งรับครบแล้ว")

    internship = Internship(
        internship_id=uuid4(),
        application_id=application.application_id,
        student_id=student.id,
        position_id=position.position_id,
        status="placed",
        start_date=application.start_date,
        end_date=application.end_date,
    )
    db.add(internship)
    # Saved before its weeks: without a relationship the session does not order them.
    _save_placement(db, db.flush)
    for week_no, first, last, due in plan_weeks(
        application.start_date, application.end_date, _deadline_days(db, student.academic_year_id)
    ):
        db.add(WeeklyPeriod(
            internship_id=internship.internship_id, week_no=week_no, start_date=first, end_date=last,
            student_deadline_at=due.astimezone(timezone.utc),
        ))

    closed: list[StudentApplication] = []
    full = position.capacity is not None and taken + 1 >= position.capacity
    for row in rows:
        if row is application:
            continue
        if row.student_id == student.id:
            row.status = "withdrawn"
            row.start_date = row.end_date = None
        # An open offer is already decided; only the undecided ones close as full.
        elif full and row.status in ("pending_review", "interview_passed"):
            row.status = "interview_rejected" if row.status == "pending_review" else "placement_rejected"
            row.closed_reason = "position_full"
            closed.append(row)
    db.query(CompanyProposal).filter(
        CompanyProposal.student_id == student.id, CompanyProposal.status == "pending"
    ).update({"status": "cancelled"}, synchronize_session=False)

    _save_placement(db, db.commit)
    db.refresh(application)
    notices = [
        _notice(db, row, "ผลการสมัครสหกิจศึกษา", f"ผล: {STATUS_TEXT[row.status]}", "ตำแหน่งรับครบแล้ว")
        for row in closed
    ]
    return _to_application_response(application), [notice for notice in notices if notice]


def _deadline_days(db: Session, academic_year_id: UUID) -> int:
    days = db.query(CwieSetting.diary_deadline_days).filter(
        CwieSetting.academic_year_id == academic_year_id).scalar()
    return 0 if days is None else days


def set_placement_dates(
    db: Session, current_user: dict, application_id: UUID, start_date: date, end_date: date
) -> tuple[StaffApplicationResponse, dict]:
    """Staff fix one student's dates, before or after the offer is confirmed (R13); returns the old ones."""
    _get_staff_for_user(db, current_user)
    application = _get_locked_application(db, application_id)
    internship = None
    if application.status == "confirmed":
        internship = db.query(Internship).filter(
            Internship.application_id == application_id, Internship.status == "placed"
        ).with_for_update().first()
    if application.status != "placement_offered" and internship is None:
        raise _refuse("wrong_status", "แก้วันได้เฉพาะใบสมัครที่รอนักศึกษายืนยัน หรือที่ฝึกที่กำลังดำเนินการ")
    old = {
        "start_date": application.start_date and application.start_date.isoformat(),
        "end_date": application.end_date and application.end_date.isoformat(),
    }
    if internship is not None:
        replan(db, internship.internship_id, start_date, end_date,
               _deadline_days(db, application.student.academic_year_id))
        internship.start_date, internship.end_date = start_date, end_date
    application.start_date, application.end_date = start_date, end_date
    _commit_application(db, application)
    return _to_staff_application_response(application), old


def cancel_placement(
    db: Session, current_user: dict, application_id: UUID, reason: str
) -> tuple[StaffApplicationResponse, Notice | None]:
    """A confirmed placement that will not start (R32, R35): the student may apply again."""
    staff = _get_staff_for_user(db, current_user)
    application = _get_locked_application(db, application_id)
    internship = db.query(Internship).filter(
        Internship.application_id == application_id, Internship.status == "placed"
    ).with_for_update().first()
    if application.status != "confirmed" or internship is None:
        raise _refuse("wrong_status", "ยกเลิกได้เฉพาะที่ฝึกที่ยืนยันแล้ว")
    if internship.start_date is not None and internship.start_date <= datetime.now(BANGKOK).date():
        raise _refuse("already_started", "เริ่มฝึกแล้ว ยกเลิกไม่ได้")

    internship.status = "cancelled"
    internship.cancel_reason = reason
    internship.closed_at = datetime.now(timezone.utc)
    internship.closed_by_staff_id = staff.staff_id
    end_mentoring(db, internship.internship_id, staff.staff_id, "ยกเลิกที่ฝึก")
    cancel_open_visits(db, internship.internship_id, "ยกเลิกที่ฝึก")
    cancel_open_slots(db, internship.internship_id, "ยกเลิกที่ฝึก")
    application.status = "withdrawn"
    _record_staff(application, staff)
    _commit_application(db, application)
    notice = _notice(
        db, application, "ยกเลิกที่ฝึกสหกิจศึกษา",
        "เจ้าหน้าที่ภาควิชายกเลิกที่ฝึกนี้",
        "คุณสมัครตำแหน่งที่เปิดรับได้อีกครั้ง",
    )
    return _to_staff_application_response(application), notice


def list_applications(
    db: Session,
    page: int,
    page_size: int,
    application_status: str | None,
    student_id: int | None,
    position_id: UUID | None,
) -> StaffApplicationListResponse:
    query = db.query(StudentApplication).options(
        joinedload(StudentApplication.student),
        joinedload(StudentApplication.position).joinedload(Position.company),
    )
    if application_status is not None:
        query = query.filter(StudentApplication.status == application_status)
    if student_id is not None:
        query = query.filter(StudentApplication.student_id == student_id)
    if position_id is not None:
        query = query.filter(StudentApplication.position_id == position_id)

    total = query.count()
    items = query.order_by(StudentApplication.applied_at.desc()).offset(
        (page - 1) * page_size
    ).limit(page_size).all()
    response_items = [
        _to_staff_application_response(application)
        for application in items
    ]
    return StaffApplicationListResponse(
        items=response_items,
        page=page,
        page_size=page_size,
        total=total,
    )


def _to_application_response(
    application: StudentApplication,
) -> ApplicationResponse:
    position = getattr(application, "position", None)
    company = getattr(position, "company", None) if position is not None else None

    application_data = ApplicationResponse.model_validate(application).model_dump()
    application_data.update(
        company_name=getattr(company, "company_name", None),
        position_name=getattr(position, "position_name", None),
        has_resume=bool(getattr(application, "resume_path", None)),
    )
    return ApplicationResponse(**application_data)


def _to_staff_application_response(
    application: StudentApplication,
) -> StaffApplicationResponse:
    student = application.student
    student_name = None
    if student is not None:
        student_name = f"{student.first_name} {student.last_name}".strip() or None

    application_data = _to_application_response(application).model_dump()
    application_data.update(
        student_name=student_name,
        student_code=student.student_id if student is not None else None,
        rejection_reason=application.rejection_reason,
        outcome_recorded_by=application.outcome_recorded_by,
        outcome_recorded_at=application.outcome_recorded_at,
    )
    return StaffApplicationResponse(**application_data)


def schedule_interview(
    db: Session,
    current_user: dict,
    application_id: UUID,
    data: InterviewScheduleRequest,
) -> tuple[StaffApplicationResponse, Notice | None]:
    _get_staff_for_user(db, current_user)
    application = _get_locked_application(db, application_id)
    if application.status != "pending_review":
        raise _refuse("wrong_status", "นัดสัมภาษณ์ได้เฉพาะใบสมัครที่รอผลสัมภาษณ์")

    before = application.interview_at
    if (
        before is not None
        and _aware(before) == data.interview_at
        and application.interview_location == data.interview_location
    ):
        return _to_staff_application_response(application), None
    # Stored as UTC: SQLite (tests) keeps the wall time and drops the zone.
    application.interview_at = data.interview_at.astimezone(timezone.utc)
    application.interview_location = data.interview_location
    _commit_application(db, application)
    notice = _notice(
        db,
        application,
        "นัดสัมภาษณ์สหกิจศึกษา" if before is None else "เปลี่ยนนัดสัมภาษณ์สหกิจศึกษา",
        f"วันเวลา: {_thai_datetime(data.interview_at)}",
        f"สถานที่หรือลิงก์: {data.interview_location}",
    )
    return _to_staff_application_response(application), notice


def record_interview_result(
    db: Session, current_user: dict, application_id: UUID, passed: bool
) -> tuple[StaffApplicationResponse, Notice | None]:
    staff = _get_staff_for_user(db, current_user)
    application = _get_locked_application(db, application_id)
    _move(application, "interview_passed" if passed else "interview_rejected")
    _record_staff(application, staff)
    _commit_application(db, application)
    return _to_staff_application_response(application), _result_notice(db, application)


def offer_placement(
    db: Session, current_user: dict, application_id: UUID
) -> tuple[StaffApplicationResponse, Notice | None]:
    staff = _get_staff_for_user(db, current_user)
    application = _get_locked_application(db, application_id, with_position=True)
    _move(application, "placement_offered")
    if _has_internship(db, application.student_id):
        raise _refuse("has_internship", "นักศึกษามีที่ฝึกแล้ว")

    # Its row is locked above, so two offers for the last place take turns.
    position = application.position
    _company_can_take(db, position, "บริษัทถูกระงับหรือปิดใช้ เสนอที่ฝึกไม่ได้")
    if position.capacity is None:
        raise _refuse("no_capacity", "กรอกจำนวนรับของตำแหน่งก่อน")
    if position.start_date is None or position.end_date is None:
        raise _refuse("no_dates", "กรอกวันเริ่มและวันสิ้นสุดของตำแหน่งก่อน")
    # The session does not flush on its own, so this application is not counted yet.
    if places_taken(db, [position.position_id]).get(position.position_id, 0) >= position.capacity:
        raise _refuse("position_full", "ตำแหน่งรับครบแล้ว")

    application.start_date = position.start_date
    application.end_date = position.end_date
    _record_staff(application, staff)
    _commit_application(db, application)
    notice = _notice(
        db, application, "บริษัทเลือกคุณเข้าฝึกสหกิจ",
        f"สถานะ: {STATUS_TEXT['placement_offered']}",
        "เข้าสู่ระบบเพื่อยืนยันหรือปฏิเสธที่ฝึก",
    )
    return _to_staff_application_response(application), notice


def record_not_chosen(
    db: Session, current_user: dict, application_id: UUID, reason: str | None
) -> tuple[StaffApplicationResponse, Notice | None]:
    """The company did not choose the student, or took its offer back."""
    staff = _get_staff_for_user(db, current_user)
    application = _get_locked_application(db, application_id)
    taking_back = application.status == "placement_offered"
    _move(application, "placement_rejected")
    if taking_back and reason is None:
        raise _refuse("reason_required", "กรอกเหตุผลที่ถอนข้อเสนอ", status.HTTP_422_UNPROCESSABLE_ENTITY)
    # For staff only: the student is told the result, not the note.
    application.rejection_reason = reason if taking_back else None
    application.start_date = application.end_date = None
    _record_staff(application, staff)
    _commit_application(db, application)
    return _to_staff_application_response(application), _result_notice(db, application)


def step_back_application(
    db: Session, current_user: dict, application_id: UUID
) -> tuple[StaffApplicationResponse, Notice | None, str]:
    """Undo a result staff recorded by mistake, before the student is placed."""
    staff = _get_staff_for_user(db, current_user)
    application = _get_locked_application(db, application_id)
    previous = application.status
    if previous not in STEP_BACK or application.closed_reason is not None:
        raise _refuse("cannot_step_back", "ถอยสถานะนี้ไม่ได้")
    if _has_internship(db, application.student_id):
        raise _refuse("has_internship", "นักศึกษามีที่ฝึกแล้ว")

    application.status = STEP_BACK[previous]
    application.rejection_reason = None
    application.start_date = application.end_date = None
    _record_staff(application, staff)
    _commit_application(db, application)
    notice = _notice(
        db, application, "แก้ไขผลการสมัครสหกิจศึกษา",
        "เจ้าหน้าที่ภาควิชาแก้ไขผลที่บันทึกไว้",
        f"สถานะปัจจุบัน: {_status_text(application)}",
    )
    return _to_staff_application_response(application), notice, previous


def get_application_settings(db: Session) -> ApplicationSettings:
    setting = _current_setting(db)
    return ApplicationSettings(
        max_concurrent_applications=setting.max_concurrent_applications if setting else None
    )


def set_application_settings(
    db: Session, current_user: dict, data: ApplicationSettings
) -> tuple[ApplicationSettings, dict]:
    """Store this round's limit and return it with the old value for the audit row."""
    year = current_academic_year(db)
    if year is None:
        raise _refuse("no_current_year", "ยังไม่ได้ตั้งรอบปีการศึกษาปัจจุบัน", status.HTTP_404_NOT_FOUND)
    setting = _current_setting(db)
    if setting is None:
        setting = CwieSetting(academic_year_id=year.year_id)
        db.add(setting)
    old = setting.max_concurrent_applications
    setting.max_concurrent_applications = data.max_concurrent_applications
    account = db.query(User.user_id).filter(User.user_id == _get_staff_for_user(db, current_user).user_id).scalar()
    setting.updated_by = account
    db.commit()
    return data, {"old": old, "new": data.max_concurrent_applications}


def _current_setting(db: Session) -> CwieSetting | None:
    year = current_academic_year(db)
    if year is None:
        return None
    return db.query(CwieSetting).filter(CwieSetting.academic_year_id == year.year_id).first()


def list_advisor_applications(
    db: Session,
    current_user: dict,
) -> list[AdvisorApplicationItem]:
    """Placed applications of the adviser's assigned students only.

    Owner policy (B1): advisers are not responsible for allocation, so they see
    only students that are both assigned to them and already placed. The queue
    therefore returns confirmed applications whose internship status is placed;
    active/unplaced applications remain a staff responsibility.
    """
    advisor = resolve_advisor_for_user(db, current_user)
    current_year = current_academic_year(db)
    if current_year is None:
        return []
    assigned_student_ids = db.query(
        AdvisorStudentAssignment.student_id
    ).filter(
        AdvisorStudentAssignment.advisor_id == advisor.advisor_id,
        AdvisorStudentAssignment.status == "active",
    )
    applications = db.query(StudentApplication).join(
        Student, Student.id == StudentApplication.student_id
    ).join(
        Internship,
        Internship.application_id == StudentApplication.application_id,
    ).options(
        joinedload(StudentApplication.student),
        joinedload(StudentApplication.position).joinedload(Position.company),
    ).filter(
        StudentApplication.student_id.in_(assigned_student_ids),
        StudentApplication.status == "confirmed",
        Internship.status == "placed",
        Student.academic_year_id == current_year.year_id,
        Student.is_active.is_(True),
    ).order_by(StudentApplication.applied_at.desc()).all()

    items = []
    for application in applications:
        student = application.student
        position = application.position
        company = position.company if position is not None else None
        student_name = ""
        if student is not None:
            student_name = f"{student.first_name} {student.last_name}".strip()
        items.append(
            AdvisorApplicationItem(
                application_id=application.application_id,
                student_id=application.student_id,
                student_code=(
                    student.student_id if student is not None else None
                ),
                student_name=student_name,
                position_id=application.position_id,
                company_name=(
                    company.company_name if company is not None else None
                ),
                position_name=(
                    position.position_name if position is not None else None
                ),
                status=application.status,
                applied_at=application.applied_at,
            )
        )
    return items
