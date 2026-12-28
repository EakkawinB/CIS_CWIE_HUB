from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.dependencies import require_role
from app.database import get_db
from app.models.job_field import JobField
from app.schemas.job_field import JobFieldCreate, JobFieldResponse, JobFieldUpdate

# No delete: a position may hold the field, so it is switched off instead (R30).
router = APIRouter(prefix="/job-fields", tags=["Job fields"])

TAKEN = "A job field with this name already exists"


def _save(db: Session, job_field: JobField) -> JobField:
    """Refuse a name another row already has, in any letter case."""
    with db.no_autoflush:
        other = db.query(JobField.job_field_id).filter(
            func.lower(JobField.name) == job_field.name.lower(),
            JobField.job_field_id != job_field.job_field_id,
        ).first()
    if other is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=TAKEN)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=TAKEN)
    db.refresh(job_field)
    return job_field


@router.get("", response_model=list[JobFieldResponse])
def list_job_fields(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    return db.query(JobField).order_by(JobField.name).all()


@router.post("", response_model=JobFieldResponse, status_code=status.HTTP_201_CREATED)
def create_job_field(
    data: JobFieldCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    job_field = JobField(job_field_id=uuid4(), **data.model_dump())
    db.add(job_field)
    return _save(db, job_field)


@router.patch("/{job_field_id}", response_model=JobFieldResponse)
def update_job_field(
    job_field_id: UUID,
    data: JobFieldUpdate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    job_field = db.get(JobField, job_field_id)
    if job_field is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job field not found")
    for name, value in data.model_dump(exclude_unset=True).items():
        setattr(job_field, name, value)
    return _save(db, job_field)
