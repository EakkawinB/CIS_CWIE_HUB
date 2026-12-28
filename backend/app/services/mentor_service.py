"""Mentor-scoped CWIE data: students, timesheets, and evaluations.

Scope rule: a mentor is responsible for the company attached to their
``mentors.company_id``. Students are visible through a placed internship whose
position belongs to that company. Every endpoint re-checks this server-side;
the frontend is never trusted for scope.
"""

from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.academic_year import current_academic_year
from app.core.identity import get_mentor_for_user, get_student_for_user
from app.models.evaluation import Evaluation
from app.models.internship import Internship
from app.models.mentor import Mentor
from app.models.position import Position
from app.models.student import Student
from app.models.timesheet import Timesheet
from app.services.position_capacity import not_cancelled
from app.schemas.evaluation import EvaluationCreate, EvaluationResponse
from app.schemas.mentor import MentorStudentResponse
from app.schemas.timesheet import (
    TimesheetCreate,
    TimesheetResponse,
    TimesheetReview,
)


def _student_name(student: Student | None) -> str:
    if student is None:
        return ""
    return f"{student.first_name} {student.last_name}".strip()


def _position_company(internship: Internship | None):
    position = internship.position if internship is not None else None
    company = position.company if position is not None else None
    return position, company


def _timesheet_query(db: Session):
    return db.query(Timesheet).options(
        joinedload(Timesheet.student),
        joinedload(Timesheet.internship)
        .joinedload(Internship.position)
        .joinedload(Position.company),
        joinedload(Timesheet.reviewer),
    )


def _evaluation_query(db: Session):
    return db.query(Evaluation).options(
        joinedload(Evaluation.student),
        joinedload(Evaluation.internship)
        .joinedload(Internship.position)
        .joinedload(Position.company),
    )


def _to_timesheet_response(row: Timesheet) -> TimesheetResponse:
    position, company = _position_company(row.internship)
    student = row.student
    return TimesheetResponse(
        timesheet_id=row.timesheet_id,
        student_id=row.student_id,
        student_code=student.student_id if student is not None else None,
        student_name=_student_name(student),
        internship_id=row.internship_id,
        company_name=company.company_name if company is not None else "",
        position_name=(
            position.position_name if position is not None else ""
        ),
        week_start_date=row.week_start_date,
        week_end_date=row.week_end_date,
        total_hours=float(row.total_hours),
        description=row.description,
        status=row.status,
        review_note=row.review_note,
        reviewed_by=row.reviewed_by,
        reviewed_at=row.reviewed_at,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def _to_evaluation_response(row: Evaluation) -> EvaluationResponse:
    position, company = _position_company(row.internship)
    student = row.student
    return EvaluationResponse(
        evaluation_id=row.evaluation_id,
        student_id=row.student_id,
        student_code=student.student_id if student is not None else None,
        student_name=_student_name(student),
        internship_id=row.internship_id,
        company_name=company.company_name if company is not None else "",
        position_name=(
            position.position_name if position is not None else ""
        ),
        mentor_id=row.mentor_id,
        period=row.period,
        criteria_scores=row.criteria_scores or {},
        total_score=float(row.total_score),
        comments=row.comments,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def list_mentor_students(
    db: Session,
    current_user: dict,
) -> list[MentorStudentResponse]:
    """Students placed at the mentor's company in the current academic year."""
    mentor = get_mentor_for_user(db, current_user)
    if mentor.company_id is None:
        return []
    year = current_academic_year(db)
    if year is None:
        return []

    rows = (
        db.query(Internship)
        .join(Student, Student.id == Internship.student_id)
        .join(Position, Position.position_id == Internship.position_id)
        .options(
            joinedload(Internship.student),
            joinedload(Internship.position).joinedload(Position.company),
        )
        .filter(
            Position.company_id == mentor.company_id,
            Internship.status == "placed",
            Student.academic_year_id == year.year_id,
            Student.is_active.is_(True),
        )
        .order_by(Student.student_id)
        .all()
    )
    responses = []
    for internship in rows:
        position, company = _position_company(internship)
        student = internship.student
        responses.append(
            MentorStudentResponse(
                student_id=student.id,
                student_code=student.student_id,
                student_name=_student_name(student),
                email=student.email,
                internship_id=internship.internship_id,
                company_name=(
                    company.company_name if company is not None else ""
                ),
                position_name=(
                    position.position_name if position is not None else ""
                ),
                internship_status=internship.status,
                start_date=internship.start_date,
                end_date=internship.end_date,
            )
        )
    return responses


def list_mentor_timesheets(
    db: Session,
    current_user: dict,
    status_filter: str | None = None,
) -> list[TimesheetResponse]:
    """Timesheets of students under the mentor's company (read-only list)."""
    mentor = get_mentor_for_user(db, current_user)
    if mentor.company_id is None:
        return []
    year = current_academic_year(db)
    if year is None:
        return []

    query = (
        _timesheet_query(db)
        .join(
            Internship,
            Timesheet.internship_id == Internship.internship_id,
        )
        .join(Student, Timesheet.student_id == Student.id)
        .join(Position, Internship.position_id == Position.position_id)
        .filter(
            Position.company_id == mentor.company_id,
            Student.academic_year_id == year.year_id,
            Student.is_active.is_(True),
        )
    )
    if status_filter is not None:
        query = query.filter(Timesheet.status == status_filter)
    rows = query.order_by(
        Timesheet.week_start_date.desc(),
        Timesheet.created_at.desc(),
    ).all()
    return [_to_timesheet_response(row) for row in rows]


def list_student_timesheets(
    db: Session,
    current_user: dict,
) -> list[TimesheetResponse]:
    """The current student's own timesheets."""
    student = get_student_for_user(db, current_user)
    rows = (
        _timesheet_query(db)
        .filter(Timesheet.student_id == student.id)
        .order_by(Timesheet.week_start_date.desc())
        .all()
    )
    return [_to_timesheet_response(row) for row in rows]


def create_student_timesheet(
    db: Session,
    current_user: dict,
    data: TimesheetCreate,
) -> TimesheetResponse:
    """Submit a weekly timesheet for the student's placed internship."""
    student = get_student_for_user(db, current_user)
    internship = (
        db.query(Internship)
        .filter(
            Internship.student_id == student.id,
            Internship.status == "placed",
        )
        .order_by(Internship.placed_at.desc())
        .first()
    )
    if internship is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No active internship for this student",
        )
    if (
        internship.start_date is not None
        and data.week_start_date < internship.start_date
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Timesheet week is outside the internship period",
        )
    if (
        internship.end_date is not None
        and data.week_end_date > internship.end_date
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Timesheet week is outside the internship period",
        )

    overlap = (
        db.query(Timesheet)
        .filter(
            Timesheet.internship_id == internship.internship_id,
            Timesheet.week_start_date <= data.week_end_date,
            Timesheet.week_end_date >= data.week_start_date,
            Timesheet.status != "rejected",
        )
        .first()
    )
    if overlap is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Timesheet week overlaps an existing entry",
        )

    # A rejected week is resubmitted in place (same row) so the unique
    # (internship, week_start_date) constraint is not violated.
    row = (
        db.query(Timesheet)
        .filter(
            Timesheet.internship_id == internship.internship_id,
            Timesheet.week_start_date == data.week_start_date,
            Timesheet.status == "rejected",
        )
        .with_for_update()
        .first()
    )
    if row is not None:
        row.week_end_date = data.week_end_date
        row.total_hours = data.total_hours
        row.description = data.description
        row.status = "pending"
        row.review_note = None
        row.reviewed_by = None
        row.reviewed_at = None
    else:
        row = Timesheet(
            student_id=student.id,
            internship_id=internship.internship_id,
            week_start_date=data.week_start_date,
            week_end_date=data.week_end_date,
            total_hours=data.total_hours,
            description=data.description,
            status="pending",
        )
        db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Timesheet for this week already exists",
        ) from None
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to create timesheet",
        ) from None

    row = (
        _timesheet_query(db)
        .filter(Timesheet.timesheet_id == row.timesheet_id)
        .one()
    )
    return _to_timesheet_response(row)


def review_timesheet(
    db: Session,
    current_user: dict,
    timesheet_id: UUID,
    data: TimesheetReview,
) -> TimesheetResponse:
    """Approve or reject a pending timesheet under the mentor's company."""
    mentor = get_mentor_for_user(db, current_user)
    if mentor.company_id is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Mentor is not assigned to a company",
        )

    locked = (
        db.query(Timesheet)
        .filter(Timesheet.timesheet_id == timesheet_id)
        .with_for_update()
        .first()
    )
    if locked is None:
        raise HTTPException(status_code=404, detail="Timesheet not found")

    row = (
        _timesheet_query(db)
        .filter(Timesheet.timesheet_id == timesheet_id)
        .one()
    )
    position, _company = _position_company(row.internship)
    if position is None or position.company_id != mentor.company_id:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not your assigned student",
        )
    if row.status != "pending":
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Timesheet has already been reviewed",
        )

    row.status = data.status
    row.review_note = data.review_note
    row.reviewed_by = mentor.mentor_id
    row.reviewed_at = datetime.now(timezone.utc)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to review timesheet",
        ) from None

    row = (
        _timesheet_query(db)
        .filter(Timesheet.timesheet_id == timesheet_id)
        .one()
    )
    return _to_timesheet_response(row)


def list_mentor_evaluations(
    db: Session,
    current_user: dict,
) -> list[EvaluationResponse]:
    """Evaluations submitted by the current mentor (own history only)."""
    mentor = get_mentor_for_user(db, current_user)
    rows = (
        _evaluation_query(db)
        .filter(Evaluation.mentor_id == mentor.mentor_id)
        .order_by(Evaluation.created_at.desc())
        .all()
    )
    return [_to_evaluation_response(row) for row in rows]


def create_evaluation(
    db: Session,
    current_user: dict,
    data: EvaluationCreate,
) -> EvaluationResponse:
    """Create one evaluation for a student under the mentor's company."""
    mentor = get_mentor_for_user(db, current_user)
    if mentor.company_id is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Mentor is not assigned to a company",
        )
    year = current_academic_year(db)
    if year is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No current academic year",
        )

    student = (
        db.query(Student)
        .filter(Student.id == data.student_id)
        .with_for_update()
        .first()
    )
    if student is None:
        raise HTTPException(status_code=404, detail="Student not found")
    if (
        student.academic_year_id != year.year_id
        or not student.is_active
    ):
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Student is not in the current academic year",
        )

    internship = (
        db.query(Internship)
        .join(Position, Internship.position_id == Position.position_id)
        .options(
            joinedload(Internship.position).joinedload(Position.company),
        )
        .filter(
            Internship.student_id == student.id,
            not_cancelled(),
            Position.company_id == mentor.company_id,
        )
        .order_by(Internship.placed_at.desc())
        .first()
    )
    if internship is None:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Student is not under your company",
        )

    existing = (
        db.query(Evaluation)
        .filter(
            Evaluation.internship_id == internship.internship_id,
            Evaluation.period == data.period,
        )
        .first()
    )
    if existing is not None:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Evaluation for this period already exists",
        )

    row = Evaluation(
        student_id=student.id,
        internship_id=internship.internship_id,
        mentor_id=mentor.mentor_id,
        period=data.period,
        criteria_scores=data.criteria_scores,
        total_score=data.total_score,
        comments=data.comments,
    )
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Evaluation for this period already exists",
        ) from None
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to create evaluation",
        ) from None

    row = (
        _evaluation_query(db)
        .filter(Evaluation.evaluation_id == row.evaluation_id)
        .one()
    )
    return _to_evaluation_response(row)
