"""Grading settings for department staff (module 8b)."""

from uuid import UUID

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.core.dependencies import require_permission
from app.core.rbac import PERM_STAFF_EXAMINATIONS_MANAGE
from app.database import get_db
from app.schemas.grading import (
    Criterion, CriterionChange, CriterionInput, EvaluationWindow, Scheme, SchemeInput,
)
from app.schemas.registration_review import WindowRequest
from app.services import grading_service
from app.services.audit_service import record_audit

router = APIRouter(prefix="/staffs", tags=["Grading"])


@router.get("/grading-scheme", response_model=Scheme)
def read_scheme(current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
                db: Session = Depends(get_db)):
    return grading_service.get_scheme(db)


@router.put("/grading-scheme", response_model=Scheme)
def write_scheme(data: SchemeInput, request: Request,
                 current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
                 db: Session = Depends(get_db)):
    old = grading_service.get_scheme(db)
    result = grading_service.save_scheme(db, data)
    record_audit(db, current_user, request, "grading.scheme_update", target_type="grading_scheme",
                 target_id=result.year_be, details={"old": old.model_dump(), "new": result.model_dump()})
    return result


@router.get("/evaluation-criteria", response_model=list[Criterion])
def read_criteria(current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
                  db: Session = Depends(get_db)):
    return grading_service.list_criteria(db)


@router.post("/evaluation-criteria", response_model=Criterion, status_code=201)
def add_criterion(data: CriterionInput, request: Request,
                  current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
                  db: Session = Depends(get_db)):
    result = grading_service.create_criterion(db, data)
    record_audit(db, current_user, request, "grading.criterion_create", target_type="evaluation_criterion",
                 target_id=result.criterion_id, details=result.model_dump(mode="json", exclude={"locked"}))
    return result


@router.put("/evaluation-criteria/{criterion_id}", response_model=Criterion)
def change_criterion(criterion_id: UUID, data: CriterionChange, request: Request,
                     current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
                     db: Session = Depends(get_db)):
    result = grading_service.update_criterion(db, criterion_id, data)
    record_audit(db, current_user, request, "grading.criterion_update", target_type="evaluation_criterion",
                 target_id=criterion_id, details=data.model_dump(mode="json"))
    return result


@router.delete("/evaluation-criteria/{criterion_id}", status_code=204)
def remove_criterion(criterion_id: UUID, request: Request,
                     current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
                     db: Session = Depends(get_db)):
    name = grading_service.delete_criterion(db, criterion_id)
    record_audit(db, current_user, request, "grading.criterion_delete", target_type="evaluation_criterion",
                 target_id=criterion_id, details={"name": name})
    return Response(status_code=204)


@router.get("/evaluation-window", response_model=EvaluationWindow)
def read_window(current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
                db: Session = Depends(get_db)):
    return grading_service.get_window(db)


@router.put("/evaluation-window", response_model=EvaluationWindow)
def write_window(data: WindowRequest, request: Request,
                 current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
                 db: Session = Depends(get_db)):
    window, changes = grading_service.set_window(db, data.opens_on, data.closes_on)
    record_audit(db, current_user, request, "cwie_settings.evaluation_window", target_type="cwie_settings",
                 target_id=window.year_be, details=changes)
    return window
