"""Mentor-scoped CWIE data: students and evaluations.

Scope rule (R5, R12, R13): a mentor sees only the placements in their own active
``mentor_assignments``. One person has a ``mentors`` row per year, so the rows
are matched by account. Every endpoint re-checks this server-side; the frontend
is never trusted for scope.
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
from app.models.mentor_assignment import MentorAssignment
from app.models.position import Position
from app.models.student import Student
from app.services.position_capacity import not_cancelled
from app.schemas.evaluation import EvaluationCreate, EvaluationResponse
from app.schemas.mentor import MentorStudentResponse


def _student_name(student: Student | None) -> str:
    if student is None:
        return ""
    return f"{student.first_name} {student.last_name}".strip()


def _position_company(internship: Internship | None):
    position = internship.position if internship is not None else None
    company = position.company if position is not None else None
    return position, company


def _my_internships(db: Session, mentor: Mentor):
    """Subquery: the placements this person mentors now."""
    return db.query(MentorAssignment.internship_id).join(
        Mentor, Mentor.mentor_id == MentorAssignment.mentor_id
    ).filter(Mentor.user_id == mentor.user_id, MentorAssignment.status == "active")


def _evaluation_query(db: Session):
    return db.query(Evaluation).options(
        joinedload(Evaluation.student),
        joinedload(Evaluation.internship)
        .joinedload(Internship.position)
        .joinedload(Position.company),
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
    """The mentor's assigned students of the current academic year."""
    mentor = get_mentor_for_user(db, current_user)
    year = current_academic_year(db)
    if year is None:
        return []

    rows = (
        db.query(Internship)
        .join(Student, Student.id == Internship.student_id)
        .options(
            joinedload(Internship.student),
            joinedload(Internship.position).joinedload(Position.company),
        )
        .filter(
            Internship.internship_id.in_(_my_internships(db, mentor)),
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


def list_mentor_evaluations(
    db: Session,
    current_user: dict,
) -> list[EvaluationResponse]:
    """Evaluations submitted by the current mentor (own history only)."""
    mentor = get_mentor_for_user(db, current_user)
    rows = (
        _evaluation_query(db)
        .filter(
            Evaluation.mentor_id == mentor.mentor_id,
            Evaluation.internship_id.in_(_my_internships(db, mentor)),
        )
        .order_by(Evaluation.created_at.desc())
        .all()
    )
    return [_to_evaluation_response(row) for row in rows]


def create_evaluation(
    db: Session,
    current_user: dict,
    data: EvaluationCreate,
) -> EvaluationResponse:
    """Create one evaluation for an assigned student."""
    mentor = get_mentor_for_user(db, current_user)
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
        .options(
            joinedload(Internship.position).joinedload(Position.company),
        )
        .filter(
            Internship.student_id == student.id,
            not_cancelled(),
            Internship.internship_id.in_(_my_internships(db, mentor)),
        )
        .order_by(Internship.placed_at.desc())
        .first()
    )
    if internship is None:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not your assigned student",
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
