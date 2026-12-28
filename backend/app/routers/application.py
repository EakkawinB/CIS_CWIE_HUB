from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile, status
from sqlalchemy.orm import Session

from app.core.dependencies import require_role
from app.database import get_db
from app.schemas.application import (
    ApplicationCreate,
    ApplicationResponse,
    MatchingResponse,
)
from app.services.application_service import (
    confirm_placement,
    create_application,
    decline_application,
    get_my_matching,
    withdraw_application,
)
from app.core.identity import get_student_for_user
from app.schemas.student_document import DocumentLink
from app.services.audit_service import record_audit
from app.services.email_service import get_email_service
from app.services.student_document_service import read_resume, resume_link


router = APIRouter(tags=["Applications"])


@router.post(
    "/applications",
    response_model=ApplicationResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_application(
    data: ApplicationCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("student")),
):
    return create_application(db, current_user, data)


@router.post(
    "/applications/with-resume",
    response_model=ApplicationResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_application_with_resume(
    position_id: UUID = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("student")),
):
    content = read_resume(db, file)
    return create_application(db, current_user, ApplicationCreate(position_id=position_id), resume=content)


@router.get("/applications/{application_id}/resume", response_model=DocumentLink)
def my_application_resume(
    application_id: UUID,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("student")),
):
    return resume_link(db, application_id, get_student_for_user(db, current_user).id)


@router.get("/matching/me", response_model=MatchingResponse)
def get_matching_status(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("student")),
):
    return get_my_matching(db, current_user)


@router.post("/applications/{application_id}/confirm", response_model=ApplicationResponse)
async def confirm(
    application_id: UUID,
    http_request: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("student")),
):
    result, notices = confirm_placement(db, current_user, application_id)
    # Saved first: a mail that fails changes nothing.
    sent = 0
    for notice in notices:
        sent += bool(await get_email_service().send_notice(*notice))
    record_audit(
        db,
        current_user,
        http_request,
        "application.confirm",
        target_type="student_application",
        target_id=application_id,
        details={"status": result.status, "closed_as_full": len(notices), "emails_sent": sent},
    )
    return result


def _own_action(action, name: str, db: Session, current_user: dict, http_request: Request, application_id: UUID):
    result = action(db, current_user, application_id)
    record_audit(
        db,
        current_user,
        http_request,
        name,
        target_type="student_application",
        target_id=application_id,
        details={"status": result.status},
    )
    return result


@router.post("/applications/{application_id}/withdraw", response_model=ApplicationResponse)
def withdraw(
    application_id: UUID,
    http_request: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("student")),
):
    return _own_action(withdraw_application, "application.withdraw", db, current_user, http_request, application_id)


@router.post("/applications/{application_id}/decline", response_model=ApplicationResponse)
def decline(
    application_id: UUID,
    http_request: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("student")),
):
    return _own_action(decline_application, "application.decline", db, current_user, http_request, application_id)
