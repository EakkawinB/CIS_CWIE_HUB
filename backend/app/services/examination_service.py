"""Staff-managed examinations and student read-only examination view."""

from datetime import datetime
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.identity import get_staff_for_user, get_student_for_user
from app.models.examination import Examination
from app.models.internship import Internship
from app.models.position import Position
from app.schemas.examination import (
    ExaminationCreate,
    ExaminationResponse,
    ExaminationUpdate,
    StaffRecordsResponse,
)
from app.services.coop_visit_service import list_staff_visits_for_internship
from app.services.position_capacity import not_cancelled


def _person_name(first_name: str | None, last_name: str | None) -> str:
    return f"{first_name or ''} {last_name or ''}".strip()


def _position_company(internship: Internship | None):
    position = internship.position if internship is not None else None
    company = position.company if position is not None else None
    return position, company


def _exam_query(db: Session):
    return db.query(Examination).options(
        joinedload(Examination.student),
        joinedload(Examination.internship)
        .joinedload(Internship.position)
        .joinedload(Position.company),
    )


def to_examination_response(row: Examination) -> ExaminationResponse:
    position, company = _position_company(row.internship)
    student = row.student
    return ExaminationResponse(
        examination_id=row.examination_id,
        internship_id=row.internship_id,
        student_id=row.student_id,
        student_code=student.student_id if student is not None else None,
        student_name=(
            _person_name(student.first_name, student.last_name)
            if student is not None
            else ""
        ),
        company_name=company.company_name if company is not None else "",
        position_name=(
            position.position_name if position is not None else ""
        ),
        exam_date=row.exam_date,
        location=row.location,
        examiners=row.examiners,
        result=row.result,
        grade=row.grade,
        status=row.status,
        created_by_staff_id=row.created_by_staff_id,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def list_staff_examinations(
    db: Session,
    current_user: dict,
    internship_id: UUID | None = None,
    student_id: int | None = None,
    status_filter: str | None = None,
    from_date: datetime | None = None,
    to_date: datetime | None = None,
) -> list[ExaminationResponse]:
    get_staff_for_user(db, current_user)
    query = _exam_query(db)
    if internship_id is not None:
        query = query.filter(Examination.internship_id == internship_id)
    if student_id is not None:
        query = query.filter(Examination.student_id == student_id)
    if status_filter is not None:
        query = query.filter(Examination.status == status_filter)
    if from_date is not None:
        query = query.filter(Examination.exam_date >= from_date)
    if to_date is not None:
        query = query.filter(Examination.exam_date <= to_date)
    rows = query.order_by(Examination.exam_date.desc()).all()
    return [to_examination_response(row) for row in rows]


def list_examinations_for_internship(
    db: Session,
    internship_id: UUID,
) -> list[ExaminationResponse]:
    rows = (
        _exam_query(db)
        .filter(Examination.internship_id == internship_id)
        .order_by(Examination.exam_date.desc())
        .all()
    )
    return [to_examination_response(row) for row in rows]


def create_examination(
    db: Session,
    current_user: dict,
    data: ExaminationCreate,
) -> ExaminationResponse:
    staff = get_staff_for_user(db, current_user)
    internship = db.get(Internship, data.internship_id)
    if internship is None:
        raise HTTPException(status_code=404, detail="Internship not found")
    if internship.status != "placed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Internship is not placed",
        )
    if (
        db.query(Examination)
        .filter(Examination.internship_id == internship.internship_id)
        .first()
        is not None
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Examination already scheduled for this internship",
        )

    row = Examination(
        internship_id=internship.internship_id,
        student_id=internship.student_id,
        exam_date=data.exam_date,
        location=data.location,
        examiners=data.examiners,
        result=data.result,
        grade=data.grade,
        status=data.status,
        created_by_staff_id=staff.staff_id,
    )
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Examination already scheduled for this internship",
        ) from None
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to schedule examination",
        ) from None

    row = (
        _exam_query(db)
        .filter(Examination.examination_id == row.examination_id)
        .one()
    )
    return to_examination_response(row)


def update_examination(
    db: Session,
    current_user: dict,
    examination_id: UUID,
    data: ExaminationUpdate,
) -> ExaminationResponse:
    get_staff_for_user(db, current_user)
    row = db.get(Examination, examination_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Examination not found")

    changes = data.model_dump(exclude_unset=True)
    for field in (
        "exam_date",
        "location",
        "examiners",
        "result",
        "grade",
        "status",
    ):
        if field in changes:
            setattr(row, field, changes[field])
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to update examination",
        ) from None

    row = (
        _exam_query(db)
        .filter(Examination.examination_id == examination_id)
        .one()
    )
    return to_examination_response(row)


def list_student_examinations(
    db: Session,
    current_user: dict,
) -> list[ExaminationResponse]:
    student = get_student_for_user(db, current_user)
    rows = (
        _exam_query(db)
        .join(Internship, Examination.internship_id == Internship.internship_id)
        .filter(Internship.student_id == student.id, not_cancelled())
        .order_by(Examination.exam_date.desc())
        .all()
    )
    return [to_examination_response(row) for row in rows]


def get_staff_records(
    db: Session,
    current_user: dict,
    internship_id: UUID,
) -> StaffRecordsResponse:
    get_staff_for_user(db, current_user)
    internship = db.get(Internship, internship_id)
    if internship is None:
        raise HTTPException(status_code=404, detail="Internship not found")
    return StaffRecordsResponse(
        internship_id=internship.internship_id,
        visits=list_staff_visits_for_internship(db, internship_id),
        examinations=list_examinations_for_internship(db, internship_id),
    )
