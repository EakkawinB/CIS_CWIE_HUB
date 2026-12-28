from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import and_, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.models.advisor import Advisor
from app.models.advisor_assignment import AdvisorStudentAssignment
from app.models.application import StudentApplication
from app.models.cwie_setting import CwieSetting
from app.models.internship import Internship
from app.models.position import Position
from app.models.staff import Staff
from app.models.student import Student
from app.models.user import User
from app.services.role_service import holds_role, roles_for_user
from app.core.academic_year import current_academic_year
from app.core.identity import (
    get_advisor_for_user as resolve_advisor_for_user,
    get_staff_for_user as resolve_staff_for_user,
    get_student_for_user as resolve_student_for_user,
)
from app.services.position_capacity import not_cancelled
from app.schemas.advisor_assignment import (
    ActiveAdvisorResponse,
    AdvisorAssignmentResponse,
    AdvisorQuota,
    AdvisorStudentResponse,
    EligibleStudentResponse,
    StudentAdvisorResponse,
)


def _full_name(first_name: str, last_name: str) -> str:
    return f"{first_name} {last_name}".strip()


def _get_staff_for_user(db: Session, current_user: dict) -> Staff:
    return resolve_staff_for_user(db, current_user)


def _get_advisor_for_user(db: Session, current_user: dict) -> Advisor:
    return resolve_advisor_for_user(db, current_user)


def _get_student_for_user(db: Session, current_user: dict) -> Student:
    return resolve_student_for_user(db, current_user)


def _assignment_query(db: Session):
    return db.query(AdvisorStudentAssignment).options(
        joinedload(AdvisorStudentAssignment.student),
        joinedload(AdvisorStudentAssignment.advisor),
    )


def _internship_query(db: Session):
    return db.query(Internship).options(
        joinedload(Internship.application),
        joinedload(Internship.student),
        joinedload(Internship.position).joinedload(Position.company),
    )


def _to_eligible_student(internship: Internship) -> EligibleStudentResponse:
    position = internship.position
    company = position.company if position is not None else None
    return EligibleStudentResponse(
        student_id=internship.student.id,
        student_code=internship.student.student_id,
        student_name=_full_name(
            internship.student.first_name,
            internship.student.last_name,
        ),
        internship_id=internship.internship_id,
        company_name=company.company_name if company is not None else "",
        position_name=position.position_name if position is not None else "",
        internship_status=internship.status,
        start_date=internship.start_date,
        end_date=internship.end_date,
    )


def _to_assignment_response(
    assignment: AdvisorStudentAssignment,
    internship: Internship | None,
    over_quota: bool = False,
) -> AdvisorAssignmentResponse:
    position = internship.position if internship is not None else None
    company = position.company if position is not None else None
    return AdvisorAssignmentResponse(
        assignment_id=assignment.assignment_id,
        student_id=assignment.student.id,
        student_code=assignment.student.student_id,
        student_name=_full_name(
            assignment.student.first_name,
            assignment.student.last_name,
        ),
        advisor_id=assignment.advisor.advisor_id,
        advisor_name=_full_name(
            assignment.advisor.first_name,
            assignment.advisor.last_name,
        ),
        company_name=company.company_name if company is not None else "",
        position_name=position.position_name if position is not None else "",
        internship_status=internship.status if internship is not None else None,
        start_date=internship.start_date if internship is not None else None,
        end_date=internship.end_date if internship is not None else None,
        assigned_at=assignment.assigned_at,
        over_quota=over_quota,
    )


def list_eligible_students(
    db: Session,
    current_user: dict,
    include_assigned: bool = False,
) -> list[EligibleStudentResponse]:
    """Placed students. By default only those still waiting for an advisor.

    ``include_assigned=True`` also returns students that already have an
    advisor (needed by the examination form, which applies to every placed
    internship).
    """
    _get_staff_for_user(db, current_user)
    query = (
        _internship_query(db)
        .join(Internship.application)
        .filter(
            StudentApplication.status == "confirmed",
            Internship.status == "placed",
        )
    )
    if not include_assigned:
        assigned_student_ids = db.query(AdvisorStudentAssignment.student_id).filter(
            AdvisorStudentAssignment.status == "active"
        )
        query = query.filter(~Internship.student_id.in_(assigned_student_ids))
    internships = query.order_by(Internship.student_id).all()
    return [_to_eligible_student(item) for item in internships]


def list_active_advisors(
    db: Session,
    current_user: dict,
) -> list[ActiveAdvisorResponse]:
    _get_staff_for_user(db, current_user)
    advisors = (
        db.query(Advisor)
        .join(Advisor.user)
        .filter(holds_role("advisor"), User.is_active.is_(True))
        .order_by(Advisor.first_name, Advisor.last_name)
        .all()
    )
    loads, quota = _advisor_loads(db), _advisor_quota(db)
    return [
        ActiveAdvisorResponse(
            advisor_id=item.advisor_id,
            advisor_name=_full_name(item.first_name, item.last_name),
            department=item.department,
            student_count=loads.get(item.advisor_id, 0),
            quota=quota,
        )
        for item in advisors
    ]


def list_assignments(
    db: Session,
    current_user: dict,
) -> list[AdvisorAssignmentResponse]:
    _get_staff_for_user(db, current_user)
    rows = (
        db.query(AdvisorStudentAssignment, Internship)
        .outerjoin(
            Internship,
            and_(Internship.student_id == AdvisorStudentAssignment.student_id, not_cancelled()),
        )
        .options(
            joinedload(AdvisorStudentAssignment.student),
            joinedload(AdvisorStudentAssignment.advisor),
            joinedload(Internship.position).joinedload(Position.company),
        )
        .filter(AdvisorStudentAssignment.status == "active")
        .order_by(AdvisorStudentAssignment.assigned_at.desc())
        .all()
    )
    return [
        _to_assignment_response(assignment, internship)
        for assignment, internship in rows
    ]


def _is_student_unique_violation(error: IntegrityError) -> bool:
    original = getattr(error, "orig", None)
    diagnostic = getattr(original, "diag", None)
    return getattr(diagnostic, "constraint_name", None) == (
        "uq_advisor_student_assignments_active_student"
    )


def _conflict(detail) -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


def _current_setting(db: Session) -> CwieSetting | None:
    year = current_academic_year(db)
    if year is None:
        return None
    return db.query(CwieSetting).filter(CwieSetting.academic_year_id == year.year_id).first()


def _advisor_quota(db: Session) -> int | None:
    setting = _current_setting(db)
    return setting.advisor_student_quota if setting else None


def _advisor_loads(db: Session) -> dict[UUID, int]:
    """Students of this round each advisor has now."""
    year = current_academic_year(db)
    if year is None:
        return {}
    rows = (
        db.query(AdvisorStudentAssignment.advisor_id, func.count())
        .join(Student, Student.id == AdvisorStudentAssignment.student_id)
        .filter(AdvisorStudentAssignment.status == "active", Student.academic_year_id == year.year_id)
        .group_by(AdvisorStudentAssignment.advisor_id)
        .all()
    )
    return dict(rows)


def _over_quota(db: Session, advisor_id: UUID, adding: int, confirmed: bool) -> bool:
    """True when this goes past the quota and Staff said to go on (R8); else refuse."""
    quota = _advisor_quota(db)
    if quota is None:
        return False
    count = _advisor_loads(db).get(advisor_id, 0)
    if count + adding <= quota:
        return False
    if not confirmed:
        db.rollback()
        raise _conflict({
            "code": "over_quota",
            "message": "อาจารย์ครบโควตาแล้ว",
            "student_count": count,
            "quota": quota,
            "adding": adding,
        })
    return True


def _lock_student(db: Session, student_id: int) -> Student:
    student = db.query(Student).filter(Student.id == student_id).with_for_update().first()
    if student is None:
        db.rollback()
        raise HTTPException(status_code=404, detail="Student not found")
    return student


def _assignable_internship(db: Session, student_id: int) -> Internship:
    internship = _internship_query(db).filter(
        Internship.student_id == student_id, not_cancelled()
    ).first()
    if internship is None:
        db.rollback()
        raise HTTPException(status_code=404, detail="Internship not found")
    if (
        internship.application.status != "confirmed"
        or internship.status != "placed"
    ):
        db.rollback()
        raise _conflict("Student is not eligible for advisor assignment")
    return internship


def _assignable_advisor(db: Session, advisor_id: UUID) -> Advisor:
    """Locked, so two Staff cannot both take the last place of a quota."""
    advisor = (
        db.query(Advisor)
        .join(Advisor.user)
        .filter(Advisor.advisor_id == advisor_id)
        .with_for_update(of=Advisor)  # not the account row: signing in writes near it
        .first()
    )
    if advisor is None:
        db.rollback()
        raise HTTPException(status_code=404, detail="Advisor not found")
    if "advisor" not in roles_for_user(db, advisor.user) or not advisor.user.is_active:
        db.rollback()
        raise _conflict("Advisor is not active")
    return advisor


def _save_assignments(db: Session, assignments: list[AdvisorStudentAssignment]) -> None:
    for assignment in assignments:
        db.add(assignment)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        if _is_student_unique_violation(error):
            raise _conflict("Student already has an advisor assignment") from None
        raise HTTPException(
            status_code=500,
            detail="Unable to create advisor assignment",
        ) from None
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to create advisor assignment",
        ) from None

    try:
        for assignment in assignments:
            db.refresh(assignment)
    except Exception:
        raise HTTPException(
            status_code=500,
            detail=(
                "Advisor assignment was saved, but the response "
                "could not be loaded"
            ),
        ) from None


def assign_advisor(
    db: Session,
    current_user: dict,
    student_ids: list[int],
    advisor_id: UUID,
    over_quota_confirmed: bool = False,
) -> list[AdvisorAssignmentResponse]:
    """Give students who have none an advisor. All of them, or none."""
    staff = _get_staff_for_user(db, current_user)

    targets = []
    for student_id in sorted(set(student_ids)):
        student = _lock_student(db, student_id)
        internship = _assignable_internship(db, student_id)
        if db.query(AdvisorStudentAssignment).filter(
            AdvisorStudentAssignment.student_id == student_id,
            AdvisorStudentAssignment.status == "active",
        ).first() is not None:
            db.rollback()
            raise _conflict("Student already has an advisor assignment")
        targets.append((student, internship))

    advisor = _assignable_advisor(db, advisor_id)
    over = _over_quota(db, advisor_id, len(targets), over_quota_confirmed)

    assignments = [
        AdvisorStudentAssignment(
            student_id=student.id,
            advisor_id=advisor_id,
            assigned_by_staff_id=staff.staff_id,
        )
        for student, _ in targets
    ]
    _save_assignments(db, assignments)

    responses = []
    for assignment, (student, internship) in zip(assignments, targets):
        assignment.student = student
        assignment.advisor = advisor
        responses.append(_to_assignment_response(assignment, internship, over))
    return responses


def create_assignment(
    db: Session,
    current_user: dict,
    student_id: int,
    advisor_id: UUID,
    over_quota_confirmed: bool = False,
) -> AdvisorAssignmentResponse:
    return assign_advisor(db, current_user, [student_id], advisor_id, over_quota_confirmed)[0]


def change_advisor(
    db: Session,
    current_user: dict,
    assignment_id: UUID,
    advisor_id: UUID,
    reason: str,
    over_quota_confirmed: bool = False,
) -> AdvisorAssignmentResponse:
    """End the current row with a reason and add the new advisor's (R12)."""
    staff = _get_staff_for_user(db, current_user)
    student_id = db.query(AdvisorStudentAssignment.student_id).filter(
        AdvisorStudentAssignment.assignment_id == assignment_id
    ).scalar()
    if student_id is None:
        db.rollback()
        raise HTTPException(status_code=404, detail="Advisor assignment not found")
    # Student first, as when assigning; then read the row again under that lock.
    student = _lock_student(db, student_id)
    old = db.query(AdvisorStudentAssignment).filter(
        AdvisorStudentAssignment.assignment_id == assignment_id,
        AdvisorStudentAssignment.status == "active",
    ).with_for_update().populate_existing().first()
    if old is None:
        db.rollback()
        raise _conflict("This assignment is no longer current")
    if old.advisor_id == advisor_id:
        db.rollback()
        raise _conflict("This advisor is already assigned")

    advisor = _assignable_advisor(db, advisor_id)
    over = _over_quota(db, advisor_id, 1, over_quota_confirmed)

    old.status = "ended"
    old.ended_at = datetime.now(timezone.utc)
    old.ended_by_staff_id = staff.staff_id
    old.end_reason = reason
    db.flush()  # one active row per student: close this one before adding the next
    assignment = AdvisorStudentAssignment(
        student_id=student_id,
        advisor_id=advisor_id,
        assigned_by_staff_id=staff.staff_id,
    )
    _save_assignments(db, [assignment])

    assignment.student = student
    assignment.advisor = advisor
    internship = _internship_query(db).filter(
        Internship.student_id == student_id, not_cancelled()
    ).first()
    return _to_assignment_response(assignment, internship, over)


def get_advisor_quota(db: Session) -> AdvisorQuota:
    return AdvisorQuota(advisor_student_quota=_advisor_quota(db))


def set_advisor_quota(db: Session, current_user: dict, data: AdvisorQuota) -> int | None:
    """Store this round's quota and return the old value for the audit row."""
    year = current_academic_year(db)
    if year is None:
        raise HTTPException(
            status_code=404,
            detail={"code": "no_current_year", "message": "ยังไม่ได้ตั้งรอบปีการศึกษาปัจจุบัน"},
        )
    setting = _current_setting(db)
    if setting is None:
        setting = CwieSetting(academic_year_id=year.year_id)
        db.add(setting)
    old = setting.advisor_student_quota
    setting.advisor_student_quota = data.advisor_student_quota
    setting.updated_by = _get_staff_for_user(db, current_user).user_id
    db.commit()
    return old


def list_my_advisor_students(
    db: Session,
    current_user: dict,
) -> list[AdvisorStudentResponse]:
    advisor = _get_advisor_for_user(db, current_user)
    current_year = current_academic_year(db)
    if current_year is None:
        return []

    rows = (
        db.query(AdvisorStudentAssignment, Internship)
        .join(
            Student,
            Student.id == AdvisorStudentAssignment.student_id,
        )
        .join(
            Internship,
            Internship.student_id == AdvisorStudentAssignment.student_id,
        )
        .options(
            joinedload(AdvisorStudentAssignment.student),
            joinedload(Internship.position).joinedload(Position.company),
        )
        .filter(
            AdvisorStudentAssignment.advisor_id == advisor.advisor_id,
            AdvisorStudentAssignment.status == "active",
            Student.academic_year_id == current_year.year_id,
            Student.is_active.is_(True),
            Internship.status == "placed",
        )
        .all()
    )
    responses = []
    for assignment, internship in rows:
        position = internship.position
        company = position.company if position is not None else None
        responses.append(
            AdvisorStudentResponse(
                student_id=assignment.student.id,
                student_code=assignment.student.student_id,
                student_name=_full_name(
                    assignment.student.first_name,
                    assignment.student.last_name,
                ),
                email=assignment.student.email,
                company_name=company.company_name if company is not None else "",
                position_name=position.position_name if position is not None else "",
                internship_status=internship.status,
                start_date=internship.start_date,
                end_date=internship.end_date,
            )
        )
    return responses


def get_my_advisor(
    db: Session,
    current_user: dict,
) -> StudentAdvisorResponse:
    student = _get_student_for_user(db, current_user)
    assignment = _assignment_query(db).filter(
        AdvisorStudentAssignment.student_id == student.id,
        AdvisorStudentAssignment.status == "active",
    ).first()
    if assignment is None:
        return StudentAdvisorResponse()
    return StudentAdvisorResponse(
        advisor_id=assignment.advisor.advisor_id,
        advisor_name=_full_name(
            assignment.advisor.first_name,
            assignment.advisor.last_name,
        ),
    )
