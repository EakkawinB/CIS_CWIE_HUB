"""Student weekly diaries and advisor review (Batch B4)."""

from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.academic_year import current_academic_year
from app.core.identity import get_advisor_for_user, get_student_for_user
from app.models.advisor_assignment import AdvisorStudentAssignment
from app.models.internship import Internship
from app.models.position import Position
from app.models.student import Student
from app.models.weekly_diary import WeeklyDiary
from app.schemas.weekly_diary import (
    WeeklyDiaryCreate,
    WeeklyDiaryResponse,
    WeeklyDiaryReview,
)


def _student_name(student: Student | None) -> str:
    if student is None:
        return ""
    return f"{student.first_name} {student.last_name}".strip()


def _position_company(internship: Internship | None):
    position = internship.position if internship is not None else None
    company = position.company if position is not None else None
    return position, company


def _diary_query(db: Session):
    return db.query(WeeklyDiary).options(
        joinedload(WeeklyDiary.student),
        joinedload(WeeklyDiary.internship)
        .joinedload(Internship.position)
        .joinedload(Position.company),
        joinedload(WeeklyDiary.reviewer),
    )


def _to_response(row: WeeklyDiary) -> WeeklyDiaryResponse:
    position, company = _position_company(row.internship)
    student = row.student
    return WeeklyDiaryResponse(
        diary_id=row.diary_id,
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
        work_content=row.work_content,
        problems=row.problems,
        total_hours=float(row.total_hours),
        status=row.status,
        review_note=row.review_note,
        reviewed_by=row.reviewed_by,
        reviewed_at=row.reviewed_at,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def _current_year_id(db: Session):
    year = current_academic_year(db)
    return year.year_id if year is not None else None


def _advisor_can_access(
    db: Session,
    advisor_id: UUID,
    student_id: int,
) -> bool:
    year_id = _current_year_id(db)
    if year_id is None:
        return False
    return (
        db.query(AdvisorStudentAssignment)
        .join(
            Student,
            Student.id == AdvisorStudentAssignment.student_id,
        )
        .filter(
            AdvisorStudentAssignment.advisor_id == advisor_id,
            AdvisorStudentAssignment.student_id == student_id,
            AdvisorStudentAssignment.status == "active",
            Student.academic_year_id == year_id,
            Student.is_active.is_(True),
        )
        .first()
        is not None
    )


def list_student_diaries(
    db: Session,
    current_user: dict,
) -> list[WeeklyDiaryResponse]:
    """The authenticated student's own weekly diaries."""
    student = get_student_for_user(db, current_user)
    rows = (
        _diary_query(db)
        .filter(WeeklyDiary.student_id == student.id)
        .order_by(WeeklyDiary.week_start_date.desc())
        .all()
    )
    return [_to_response(row) for row in rows]


def create_student_diary(
    db: Session,
    current_user: dict,
    data: WeeklyDiaryCreate,
) -> WeeklyDiaryResponse:
    """Submit a weekly diary for the student's placed internship."""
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
            detail="Diary week is outside the internship period",
        )
    if (
        internship.end_date is not None
        and data.week_end_date > internship.end_date
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Diary week is outside the internship period",
        )

    overlap = (
        db.query(WeeklyDiary)
        .filter(
            WeeklyDiary.internship_id == internship.internship_id,
            WeeklyDiary.week_start_date <= data.week_end_date,
            WeeklyDiary.week_end_date >= data.week_start_date,
            WeeklyDiary.status != "rejected",
        )
        .first()
    )
    if overlap is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Diary week overlaps an existing entry",
        )

    # A rejected week is resubmitted in place (same row) so the unique
    # (internship, week_start_date) constraint is not violated.
    row = (
        db.query(WeeklyDiary)
        .filter(
            WeeklyDiary.internship_id == internship.internship_id,
            WeeklyDiary.week_start_date == data.week_start_date,
            WeeklyDiary.status == "rejected",
        )
        .with_for_update()
        .first()
    )
    if row is not None:
        row.week_end_date = data.week_end_date
        row.work_content = data.work_content
        row.problems = data.problems
        row.total_hours = data.total_hours
        row.status = "pending"
        row.review_note = None
        row.reviewed_by = None
        row.reviewed_at = None
    else:
        row = WeeklyDiary(
            student_id=student.id,
            internship_id=internship.internship_id,
            week_start_date=data.week_start_date,
            week_end_date=data.week_end_date,
            work_content=data.work_content,
            problems=data.problems,
            total_hours=data.total_hours,
            status="pending",
        )
        db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Diary for this week already exists",
        ) from None
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to create diary",
        ) from None

    row = (
        _diary_query(db)
        .filter(WeeklyDiary.diary_id == row.diary_id)
        .one()
    )
    return _to_response(row)


def list_advisor_diaries(
    db: Session,
    current_user: dict,
    status_filter: str | None = None,
) -> list[WeeklyDiaryResponse]:
    """Placed diaries of students assigned to the adviser (B1 policy)."""
    advisor = get_advisor_for_user(db, current_user)
    year_id = _current_year_id(db)
    if year_id is None:
        return []

    assigned_student_ids = db.query(
        AdvisorStudentAssignment.student_id
    ).filter(
        AdvisorStudentAssignment.advisor_id == advisor.advisor_id,
        AdvisorStudentAssignment.status == "active",
    )
    query = (
        _diary_query(db)
        .join(
            Internship,
            WeeklyDiary.internship_id == Internship.internship_id,
        )
        .join(Student, WeeklyDiary.student_id == Student.id)
        .filter(
            WeeklyDiary.student_id.in_(assigned_student_ids),
            Internship.status == "placed",
            Student.academic_year_id == year_id,
            Student.is_active.is_(True),
        )
    )
    if status_filter is not None:
        query = query.filter(WeeklyDiary.status == status_filter)
    rows = query.order_by(WeeklyDiary.week_start_date.desc()).all()
    return [_to_response(row) for row in rows]


def review_diary(
    db: Session,
    current_user: dict,
    diary_id: UUID,
    data: WeeklyDiaryReview,
) -> WeeklyDiaryResponse:
    """Approve/reject a pending diary of an assigned, placed student."""
    advisor = get_advisor_for_user(db, current_user)

    locked = (
        db.query(WeeklyDiary)
        .filter(WeeklyDiary.diary_id == diary_id)
        .with_for_update()
        .first()
    )
    if locked is None:
        raise HTTPException(status_code=404, detail="Diary not found")

    row = (
        _diary_query(db)
        .filter(WeeklyDiary.diary_id == diary_id)
        .one()
    )
    if row.internship is None or row.internship.status != "placed":
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Diary is not for a placed internship",
        )
    if not _advisor_can_access(db, advisor.advisor_id, row.student_id):
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not your assigned student",
        )
    if row.status != "pending":
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Diary has already been reviewed",
        )

    row.status = data.status
    row.review_note = data.review_note
    row.reviewed_by = advisor.advisor_id
    row.reviewed_at = datetime.now(timezone.utc)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to review diary",
        ) from None

    row = (
        _diary_query(db)
        .filter(WeeklyDiary.diary_id == diary_id)
        .one()
    )
    return _to_response(row)
