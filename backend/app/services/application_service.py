from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.academic_year import current_academic_year
from app.models.advisor_assignment import AdvisorStudentAssignment
from app.models.application import ACTIVE_APPLICATION_STATUSES, StudentApplication
from app.models.internship import Internship
from app.models.position import Position
from app.models.staff import Staff
from app.models.student import Student
from app.core.identity import (
    get_advisor_for_user as resolve_advisor_for_user,
    get_staff_for_user as resolve_staff_for_user,
    get_student_for_user as resolve_student_for_user,
)
from app.core.rbac import ROLE_ADVISOR, normalize_role
from app.schemas.application import (
    AdvisorApplicationItem,
    ApplicationCreate,
    ApplicationResponse,
    InterviewAttendanceRequest,
    InterviewScheduleRequest,
    MatchingResponse,
    RejectionRequest,
    StaffApplicationResponse,
    StaffApplicationListResponse,
)


def _get_student_for_user(db: Session, current_user: dict) -> Student:
    return resolve_student_for_user(db, current_user)


def _get_staff_for_user(db: Session, current_user: dict) -> Staff:
    return resolve_staff_for_user(db, current_user)


def _resolve_decision_actor(
    db: Session,
    current_user: dict,
) -> tuple[str, UUID | None, UUID | None]:
    """Return ``(role, staff_id, advisor_id)`` for the decision maker.

    ``outcome_recorded_by`` keeps the staff FK, while an adviser is stored in
    ``outcome_recorded_by_advisor_id`` together with ``outcome_recorded_by_role``.
    """
    if normalize_role(current_user.get("role")) == ROLE_ADVISOR:
        advisor = resolve_advisor_for_user(db, current_user)
        return "advisor", None, advisor.advisor_id
    staff = _get_staff_for_user(db, current_user)
    return "staff", staff.staff_id, None


def _ensure_advisor_scope(
    db: Session,
    advisor_id: UUID,
    student_id: int,
) -> None:
    """Advisers may only decide applications of their assigned students."""
    assignment = db.query(AdvisorStudentAssignment).filter(
        AdvisorStudentAssignment.advisor_id == advisor_id,
        AdvisorStudentAssignment.student_id == student_id,
    ).first()
    if assignment is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not your assigned student",
        )


def _get_locked_application(db: Session, application_id: UUID) -> StudentApplication:
    application_identity = db.query(
        StudentApplication.application_id,
        StudentApplication.student_id,
    ).filter(
        StudentApplication.application_id == application_id
    ).first()
    if application_identity is None:
        raise HTTPException(status_code=404, detail="Application not found")

    db.query(Student).filter(
        Student.id == application_identity.student_id
    ).with_for_update().one()

    return db.query(StudentApplication).filter(
        StudentApplication.application_id == application_id
    ).with_for_update().one()


def _ensure_position_capacity(
    db: Session,
    application: StudentApplication,
) -> Position:
    """Lock and return the position after checking status and capacity.

    A closed position cannot be accepted. Capacity is the number of non-closed
    internships for the position; it is counted, not decremented, so the count
    is the source of truth. The position row is locked first so two accepts for
    the same position are serialized on PostgreSQL; the count then sees every
    committed placement. ``positions.capacity`` NULL means unlimited.
    """
    position = db.query(Position).filter(
        Position.position_id == application.position_id
    ).with_for_update().first()
    if position is None:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Position not found for this application",
        )
    if position.status != "open":
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Position is not open",
        )
    if position.capacity is None:
        return position

    active_internships = db.query(func.count(Internship.internship_id)).filter(
        Internship.position_id == position.position_id,
        or_(Internship.status.is_(None), Internship.status != "closed"),
    ).scalar()
    if (active_internships or 0) >= position.capacity:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Position capacity is full",
        )
    return position


def _ensure_active(application: StudentApplication) -> None:
    if application.status not in ACTIVE_APPLICATION_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Application is no longer active",
        )


def _commit_application(db: Session, application: StudentApplication) -> None:
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Unable to update application")
    db.refresh(application)


def create_application(
    db: Session,
    current_user: dict,
    data: ApplicationCreate,
) -> ApplicationResponse:
    student = _get_student_for_user(db, current_user)
    db.query(Student).filter(Student.id == student.id).with_for_update().one()

    position = db.query(Position).filter(
        Position.position_id == data.position_id
    ).first()
    if position is None:
        raise HTTPException(status_code=404, detail="Position not found")
    if position.status != "open":
        raise HTTPException(status_code=409, detail="Position is not open")

    if db.query(Internship).filter(Internship.student_id == student.id).first():
        raise HTTPException(
            status_code=409,
            detail="Student already has an internship",
        )

    active_application = db.query(StudentApplication).filter(
        StudentApplication.student_id == student.id,
        StudentApplication.status.in_(ACTIVE_APPLICATION_STATUSES),
    ).first()
    if active_application:
        raise HTTPException(
            status_code=409,
            detail="Student already has an active application",
        )

    application = StudentApplication(
        student_id=student.id,
        position_id=position.position_id,
        status="applied",
    )
    db.add(application)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Application conflicts with an existing record",
        )
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Unable to create application")
    db.refresh(application)
    return _to_application_response(application)


def get_my_matching(db: Session, current_user: dict) -> MatchingResponse:
    student = _get_student_for_user(db, current_user)
    history = db.query(StudentApplication).options(
        joinedload(StudentApplication.position).joinedload(Position.company),
    ).filter(
        StudentApplication.student_id == student.id
    ).order_by(StudentApplication.applied_at.desc()).all()
    active = next(
        (item for item in history if item.status in ACTIVE_APPLICATION_STATUSES),
        None,
    )
    internship = db.query(Internship).filter(
        Internship.student_id == student.id
    ).first()
    return MatchingResponse(
        active_application=(
            _to_application_response(active) if active is not None else None
        ),
        internship=internship,
        application_history=[
            _to_application_response(item) for item in history
        ],
    )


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
    )
    return StaffApplicationResponse(**application_data)


def schedule_interview(
    db: Session,
    current_user: dict,
    application_id: UUID,
    data: InterviewScheduleRequest,
) -> ApplicationResponse:
    _get_staff_for_user(db, current_user)
    application = _get_locked_application(db, application_id)
    if application.status != "applied":
        db.rollback()
        raise HTTPException(status_code=409, detail="Interview cannot be scheduled")

    application.interview_at = data.interview_at
    application.interview_channel = data.interview_channel
    application.interview_location = data.interview_location
    application.interview_details = data.interview_details
    application.interview_attended = None
    application.interview_completed_at = None
    application.status = "interview_scheduled"
    _commit_application(db, application)
    return _to_application_response(application)


def record_attendance(
    db: Session,
    current_user: dict,
    application_id: UUID,
    data: InterviewAttendanceRequest,
) -> ApplicationResponse:
    _get_staff_for_user(db, current_user)
    application = _get_locked_application(db, application_id)
    if application.status != "interview_scheduled":
        db.rollback()
        raise HTTPException(status_code=409, detail="Attendance cannot be recorded")
    if application.interview_attended is not None:
        db.rollback()
        raise HTTPException(status_code=409, detail="Attendance is already recorded")

    application.interview_attended = data.attended
    application.interview_completed_at = datetime.now(timezone.utc)
    _commit_application(db, application)
    return _to_application_response(application)


def mark_waiting_result(
    db: Session,
    current_user: dict,
    application_id: UUID,
) -> ApplicationResponse:
    _get_staff_for_user(db, current_user)
    application = _get_locked_application(db, application_id)
    if application.status not in {"applied", "interview_scheduled"}:
        db.rollback()
        raise HTTPException(status_code=409, detail="Status cannot move to waiting result")

    application.status = "waiting_result"
    _commit_application(db, application)
    return _to_application_response(application)


def reject_application(
    db: Session,
    current_user: dict,
    application_id: UUID,
    data: RejectionRequest,
) -> ApplicationResponse:
    role, staff_id, advisor_id = _resolve_decision_actor(db, current_user)
    application = _get_locked_application(db, application_id)
    if advisor_id is not None:
        _ensure_advisor_scope(db, advisor_id, application.student_id)
    _ensure_active(application)

    application.status = "rejected"
    application.rejection_reason = data.rejection_reason
    application.outcome_recorded_by_role = role
    if staff_id is not None:
        application.outcome_recorded_by = staff_id
    if advisor_id is not None:
        application.outcome_recorded_by_advisor_id = advisor_id
    application.outcome_recorded_at = datetime.now(timezone.utc)
    _commit_application(db, application)
    return _to_application_response(application)


def accept_application(
    db: Session,
    current_user: dict,
    application_id: UUID,
) -> Internship:
    role, staff_id, advisor_id = _resolve_decision_actor(db, current_user)
    application = _get_locked_application(db, application_id)
    if advisor_id is not None:
        _ensure_advisor_scope(db, advisor_id, application.student_id)
    _ensure_active(application)

    if db.query(Internship).filter(
        Internship.student_id == application.student_id
    ).first():
        db.rollback()
        raise HTTPException(status_code=409, detail="Student already has an internship")

    position = _ensure_position_capacity(db, application)

    application.status = "accepted"
    application.outcome_recorded_by_role = role
    if staff_id is not None:
        application.outcome_recorded_by = staff_id
    if advisor_id is not None:
        application.outcome_recorded_by_advisor_id = advisor_id
    application.outcome_recorded_at = datetime.now(timezone.utc)

    if position.company_id is not None:
        student = db.query(Student).filter(
            Student.id == application.student_id
        ).with_for_update().one()
        student.company_id = position.company_id
    internship = Internship(
        application_id=application.application_id,
        student_id=application.student_id,
        position_id=application.position_id,
        status="placed",
    )
    db.add(internship)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Application acceptance conflicts with an existing record",
        )
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Unable to accept application")
    db.refresh(internship)
    return internship


def list_advisor_applications(
    db: Session,
    current_user: dict,
) -> list[AdvisorApplicationItem]:
    """Placed applications of the adviser's assigned students only.

    Owner policy (B1): advisers are not responsible for allocation, so they see
    only students that are both assigned to them and already placed. The queue
    therefore returns accepted applications whose internship status is placed;
    active/unplaced applications remain a staff responsibility.
    """
    advisor = resolve_advisor_for_user(db, current_user)
    current_year = current_academic_year(db)
    if current_year is None:
        return []
    assigned_student_ids = db.query(
        AdvisorStudentAssignment.student_id
    ).filter(
        AdvisorStudentAssignment.advisor_id == advisor.advisor_id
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
        StudentApplication.status == "accepted",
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
