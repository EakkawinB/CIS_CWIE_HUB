from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.core.dependencies import require_role
from app.core.identity import get_student_for_user
from app.core.rbac import normalize_role
from app.models.company import Company
from app.models.position import Position
from app.schemas.position import (
    PositionCreate,
    PositionUpdate,
    PositionResponse,
)
from app.models.internship import Internship
from app.models.job_field import JobField
from app.services.position_capacity import occupies_a_place, placed_count
from app.services.public_service import position_open_to, visible_company


router = APIRouter(
    prefix="/positions",
    tags=["Positions"],
)


def _positions_for(db: Session, current_user: dict):
    """A student sees what they may apply to; other roles are unfiltered."""
    query = db.query(Position)
    if normalize_role(current_user.get("role")) == "student":
        student = get_student_for_user(db, current_user)
        query = query.join(Company, Position.company_id == Company.company_id).filter(
            *visible_company(), position_open_to(student.id)
        )
    return query


def _with_taken(db: Session, current_user: dict, positions: list[Position]) -> list[Position]:
    """Staff see how many places each position has used."""
    if normalize_role(current_user.get("role")) == "staff":
        counts = dict(
            db.query(Internship.position_id, placed_count())
            .filter(occupies_a_place(), Internship.position_id.in_([p.position_id for p in positions]))
            .group_by(Internship.position_id)
            .all()
        )
        for position in positions:
            position.taken = counts.get(position.position_id, 0)
    return positions


def _check_position(db: Session, position: Position, held_job_field: UUID | None) -> None:
    if position.start_date and position.end_date and position.end_date < position.start_date:
        raise HTTPException(status_code=422, detail="The end date cannot be before the start date")
    # A field switched off stays on the position that already has it.
    if position.job_field_id and position.job_field_id != held_job_field:
        with db.no_autoflush:
            job_field = db.get(JobField, position.job_field_id)
        if job_field is None or not job_field.is_active:
            raise HTTPException(status_code=422, detail="Choose a job field that is in use")


# =========================================================
# GET ALL POSITIONS
# ทุก role ที่ login สามารถดูได้
# =========================================================
@router.get(
    "",
    response_model=list[PositionResponse],
)
def get_positions(
    db: Session = Depends(get_db),
    current_user: dict = Depends(
        require_role("student", "staff")
    ),
):
    return _with_taken(db, current_user, _positions_for(db, current_user).all())


@router.get(
    "/{position_id}",
    response_model=PositionResponse,
)
def get_position(
    position_id: UUID,
    db: Session = Depends(get_db),
    current_user: dict = Depends(
        require_role("student", "staff")
    ),
):
    position = (
        _positions_for(db, current_user)
        .filter(Position.position_id == position_id)
        .first()
    )

    if not position:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Position not found",
        )

    return _with_taken(db, current_user, [position])[0]


@router.post(
    "",
    response_model=PositionResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_position(
    data: PositionCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    # ตรวจว่าบริษัทมีอยู่จริง
    company = (
        db.query(Company)
        .filter(Company.company_id == data.company_id)
        .first()
    )

    if not company:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Company not found",
        )

    position = Position(
        position_id=uuid4(),
        **data.model_dump(),
    )
    _check_position(db, position, None)

    db.add(position)
    db.commit()
    db.refresh(position)

    return position


@router.patch(
    "/{position_id}",
    response_model=PositionResponse,
)
def update_position(
    position_id: UUID,
    data: PositionUpdate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    position = (
        db.query(Position)
        .filter(Position.position_id == position_id)
        .first()
    )

    if not position:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Position not found",
        )

    update_data = data.model_dump(exclude_unset=True)

    # ถ้ามีการเปลี่ยน company_id
    # ต้องตรวจว่าบริษัทปลายทางมีจริง
    if "company_id" in update_data:
        company = (
            db.query(Company)
            .filter(Company.company_id == update_data["company_id"])
            .first()
        )

        if not company:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Company not found",
            )

    held_job_field = position.job_field_id

    for field, value in update_data.items():
        setattr(position, field, value)

    _check_position(db, position, held_job_field)

    db.commit()
    db.refresh(position)

    return position


@router.delete(
    "/{position_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_position(
    position_id: UUID,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    position = (
        db.query(Position)
        .filter(Position.position_id == position_id)
        .first()
    )

    if not position:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Position not found",
        )

    # Soft delete: applications/internships still reference this row.
    position.status = "closed"
    db.commit()

    return None

