"""Staff-managed cooperative-education visits and adviser read scope."""

from datetime import date
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.core.academic_year import current_academic_year
from app.core.identity import get_advisor_for_user, get_staff_for_user
from app.models.advisor import Advisor
from app.models.advisor_assignment import AdvisorStudentAssignment
from app.models.coop_visit import CoopVisit
from app.models.internship import Internship
from app.models.position import Position
from app.models.staff import Staff
from app.models.student import Student
from app.schemas.coop_visit import (
    CoopVisitCreate,
    CoopVisitResponse,
    CoopVisitUpdate,
)


def _person_name(first_name: str | None, last_name: str | None) -> str:
    return f"{first_name or ''} {last_name or ''}".strip()


def _position_company(internship: Internship | None):
    position = internship.position if internship is not None else None
    company = position.company if position is not None else None
    return position, company


def _visit_query(db: Session):
    return db.query(CoopVisit).options(
        joinedload(CoopVisit.student),
        joinedload(CoopVisit.internship)
        .joinedload(Internship.position)
        .joinedload(Position.company),
    )


def _visitor_name(db: Session, visit: CoopVisit) -> str:
    if visit.visitor_role == "staff":
        person = db.get(Staff, visit.visitor_id)
        if person is not None:
            return _person_name(person.first_name, person.last_name)
    elif visit.visitor_role == "advisor":
        person = db.get(Advisor, visit.visitor_id)
        if person is not None:
            return _person_name(person.first_name, person.last_name)
    return ""


def to_visit_response(db: Session, row: CoopVisit) -> CoopVisitResponse:
    position, company = _position_company(row.internship)
    student = row.student
    return CoopVisitResponse(
        visit_id=row.visit_id,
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
        visitor_role=row.visitor_role,
        visitor_id=row.visitor_id,
        visitor_name=_visitor_name(db, row),
        visit_date=row.visit_date,
        summary=row.summary,
        recommendation=row.recommendation,
        status=row.status,
        created_by_staff_id=row.created_by_staff_id,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def _validate_visitor(
    db: Session,
    visitor_role: str,
    visitor_id: UUID,
) -> None:
    if visitor_role == "staff":
        if db.get(Staff, visitor_id) is None:
            raise HTTPException(
                status_code=404, detail="Visitor staff not found"
            )
        return
    if visitor_role == "advisor":
        if db.get(Advisor, visitor_id) is None:
            raise HTTPException(
                status_code=404, detail="Visitor advisor not found"
            )
        return
    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail="visitor_role must be staff or advisor",
    )


def list_staff_visits(
    db: Session,
    current_user: dict,
    internship_id: UUID | None = None,
    visitor_role: str | None = None,
    visitor_id: UUID | None = None,
    status_filter: str | None = None,
    from_date: date | None = None,
    to_date: date | None = None,
) -> list[CoopVisitResponse]:
    get_staff_for_user(db, current_user)
    query = _visit_query(db)
    if internship_id is not None:
        query = query.filter(CoopVisit.internship_id == internship_id)
    if visitor_role is not None:
        query = query.filter(CoopVisit.visitor_role == visitor_role)
    if visitor_id is not None:
        query = query.filter(CoopVisit.visitor_id == visitor_id)
    if status_filter is not None:
        query = query.filter(CoopVisit.status == status_filter)
    if from_date is not None:
        query = query.filter(CoopVisit.visit_date >= from_date)
    if to_date is not None:
        query = query.filter(CoopVisit.visit_date <= to_date)
    rows = query.order_by(CoopVisit.visit_date.desc()).all()
    return [to_visit_response(db, row) for row in rows]


def list_staff_visits_for_internship(
    db: Session,
    internship_id: UUID,
) -> list[CoopVisitResponse]:
    rows = (
        _visit_query(db)
        .filter(CoopVisit.internship_id == internship_id)
        .order_by(CoopVisit.visit_date.desc())
        .all()
    )
    return [to_visit_response(db, row) for row in rows]


def create_visit(
    db: Session,
    current_user: dict,
    data: CoopVisitCreate,
) -> CoopVisitResponse:
    staff = get_staff_for_user(db, current_user)
    internship = db.get(Internship, data.internship_id)
    if internship is None:
        raise HTTPException(status_code=404, detail="Internship not found")
    if internship.status != "placed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Internship is not placed",
        )
    _validate_visitor(db, data.visitor_role, data.visitor_id)

    row = CoopVisit(
        internship_id=internship.internship_id,
        student_id=internship.student_id,
        visitor_role=data.visitor_role,
        visitor_id=data.visitor_id,
        visit_date=data.visit_date,
        summary=data.summary,
        recommendation=data.recommendation,
        status=data.status,
        created_by_staff_id=staff.staff_id,
    )
    db.add(row)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to create visit",
        ) from None

    row = _visit_query(db).filter(CoopVisit.visit_id == row.visit_id).one()
    return to_visit_response(db, row)


def update_visit(
    db: Session,
    current_user: dict,
    visit_id: UUID,
    data: CoopVisitUpdate,
) -> CoopVisitResponse:
    get_staff_for_user(db, current_user)
    row = db.get(CoopVisit, visit_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Visit not found")

    changes = data.model_dump(exclude_unset=True)
    visitor_role = changes.get("visitor_role", row.visitor_role)
    visitor_id = changes.get("visitor_id", row.visitor_id)
    if "visitor_role" in changes or "visitor_id" in changes:
        _validate_visitor(db, visitor_role, visitor_id)
        row.visitor_role = visitor_role
        row.visitor_id = visitor_id
    for field in ("visit_date", "summary", "recommendation", "status"):
        if field in changes:
            setattr(row, field, changes[field])
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to update visit",
        ) from None

    row = _visit_query(db).filter(CoopVisit.visit_id == visit_id).one()
    return to_visit_response(db, row)


def delete_visit(
    db: Session,
    current_user: dict,
    visit_id: UUID,
) -> dict:
    get_staff_for_user(db, current_user)
    row = db.get(CoopVisit, visit_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Visit not found")
    details = {
        "visit_id": row.visit_id,
        "internship_id": row.internship_id,
        "student_id": row.student_id,
        "visitor_role": row.visitor_role,
        "status": row.status,
    }
    db.delete(row)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to delete visit",
        ) from None
    return details


def list_advisor_visits(
    db: Session,
    current_user: dict,
    status_filter: str | None = None,
) -> list[CoopVisitResponse]:
    """Visits of placed students assigned to the current adviser (B1 policy)."""
    advisor = get_advisor_for_user(db, current_user)
    year = current_academic_year(db)
    if year is None:
        return []

    assigned_student_ids = db.query(
        AdvisorStudentAssignment.student_id
    ).filter(
        AdvisorStudentAssignment.advisor_id == advisor.advisor_id,
        AdvisorStudentAssignment.status == "active",
    )
    query = (
        _visit_query(db)
        .join(Internship, CoopVisit.internship_id == Internship.internship_id)
        .join(Student, CoopVisit.student_id == Student.id)
        .filter(
            CoopVisit.student_id.in_(assigned_student_ids),
            Internship.status == "placed",
            Student.academic_year_id == year.year_id,
            Student.is_active.is_(True),
        )
    )
    if status_filter is not None:
        query = query.filter(CoopVisit.status == status_filter)
    rows = query.order_by(CoopVisit.visit_date.desc()).all()
    return [to_visit_response(db, row) for row in rows]
