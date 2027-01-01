"""Score forms (module 8b). Who may open which form is decided in the service by assignment or membership."""

from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.core.dependencies import require_permission
from app.core.rbac import (
    PERM_ADVISOR_EVALUATION_REVIEW, PERM_EXAM_COMMITTEE, PERM_MENTOR_EVALUATION_READ,
    PERM_MENTOR_EVALUATION_SUBMIT, PERM_STAFF_EXAMINATIONS_MANAGE,
)
from app.database import get_db
from app.schemas.final_evaluation import (
    CommitteeInput, CommitteeSheet, EvaluationForm, EvaluationInput, EvaluationList, ReopenRequest,
    StudentEvaluations,
)
from app.services import evaluation_service
from app.services.audit_service import record_audit

router = APIRouter(tags=["Evaluation"])


def _audit_save(db, current_user, request, kind, evaluation_id, submitted: bool, form) -> None:
    # Drafts are the evaluator's own notes. Each submission keeps what was sent, so a
    # corrected one leaves the earlier version behind (R12).
    if submitted:
        record_audit(db, current_user, request, "evaluation.submit", target_type=f"{kind}_evaluation",
                     target_id=evaluation_id,
                     details=form.model_dump(mode="json", include={"criteria", "comment"}))


@router.get("/mentors/me/final-evaluations", response_model=EvaluationList)
def mentor_students(current_user=Depends(require_permission(PERM_MENTOR_EVALUATION_READ)),
                    db: Session = Depends(get_db)):
    return evaluation_service.my_students(db, current_user, "mentor")


@router.get("/mentors/me/final-evaluations/{internship_id}", response_model=EvaluationForm)
def mentor_form(internship_id: UUID, current_user=Depends(require_permission(PERM_MENTOR_EVALUATION_READ)),
                db: Session = Depends(get_db)):
    return evaluation_service.my_form(db, current_user, "mentor", internship_id)


@router.put("/mentors/me/final-evaluations/{internship_id}", response_model=EvaluationForm)
def mentor_save(internship_id: UUID, data: EvaluationInput, request: Request,
                current_user=Depends(require_permission(PERM_MENTOR_EVALUATION_SUBMIT)),
                db: Session = Depends(get_db)):
    form, evaluation_id = evaluation_service.save(db, current_user, "mentor", internship_id, data)
    _audit_save(db, current_user, request, "mentor", evaluation_id, data.submit, form)
    return form


@router.get("/advisors/me/final-evaluations", response_model=EvaluationList)
def advisor_students(current_user=Depends(require_permission(PERM_ADVISOR_EVALUATION_REVIEW)),
                     db: Session = Depends(get_db)):
    return evaluation_service.my_students(db, current_user, "advisor")


@router.get("/advisors/me/final-evaluations/{internship_id}", response_model=EvaluationForm)
def advisor_form(internship_id: UUID, current_user=Depends(require_permission(PERM_ADVISOR_EVALUATION_REVIEW)),
                 db: Session = Depends(get_db)):
    return evaluation_service.my_form(db, current_user, "advisor", internship_id)


@router.put("/advisors/me/final-evaluations/{internship_id}", response_model=EvaluationForm)
def advisor_save(internship_id: UUID, data: EvaluationInput, request: Request,
                 current_user=Depends(require_permission(PERM_ADVISOR_EVALUATION_REVIEW)),
                 db: Session = Depends(get_db)):
    form, evaluation_id = evaluation_service.save(db, current_user, "advisor", internship_id, data)
    _audit_save(db, current_user, request, "advisor", evaluation_id, data.submit, form)
    return form


@router.get("/exam/committee/slots/{slot_id}/score", response_model=CommitteeSheet)
def committee_sheet(slot_id: UUID, current_user=Depends(require_permission(PERM_EXAM_COMMITTEE)),
                    db: Session = Depends(get_db)):
    return evaluation_service.committee_sheet(db, current_user, slot_id)


@router.put("/exam/committee/slots/{slot_id}/score", response_model=CommitteeSheet)
def committee_save(slot_id: UUID, data: CommitteeInput, request: Request,
                   current_user=Depends(require_permission(PERM_EXAM_COMMITTEE)),
                   db: Session = Depends(get_db)):
    sheet, evaluation_id = evaluation_service.committee_save(db, current_user, slot_id, data)
    _audit_save(db, current_user, request, "committee", evaluation_id, data.submit, sheet)
    return sheet


@router.get("/staffs/evaluations", response_model=list[StudentEvaluations])
def overview(current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
             db: Session = Depends(get_db)):
    return evaluation_service.overview(db)


@router.post("/staffs/evaluations/{kind}/{evaluation_id}/reopen", status_code=200)
def reopen(kind: Literal["mentor", "advisor", "committee"], evaluation_id: UUID, data: ReopenRequest,
           request: Request, current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
           db: Session = Depends(get_db)):
    reason, internship_id = evaluation_service.reopen(db, kind, evaluation_id, data.reason)
    record_audit(db, current_user, request, "evaluation.reopen", target_type=f"{kind}_evaluation",
                 target_id=evaluation_id, details={"reason": reason, "internship_id": str(internship_id)})
    return {"status": "draft"}
