from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.core.dependencies import require_permission, require_role
from app.core.rbac import PERM_APPLICATION_DECIDE
from app.database import get_db
from app.schemas.application import (
    ApplicationSettings,
    ApplicationStatus,
    CancelPlacementRequest,
    InterviewResultRequest,
    InterviewScheduleRequest,
    NotChosenRequest,
    PlacementDatesRequest,
    StaffApplicationListResponse,
    StaffApplicationResponse,
    StepBackRequest,
)
from app.schemas.student_document import DocumentLink
from app.services.audit_service import record_audit
from app.services.email_service import get_email_service
from app.services.student_document_service import resume_link
from app.services.application_service import (
    cancel_placement,
    get_application_settings,
    list_applications,
    offer_placement,
    record_interview_result,
    record_not_chosen,
    schedule_interview,
    set_application_settings,
    set_placement_dates,
    step_back_application,
)


router = APIRouter(prefix="/staffs", tags=["Staff Applications"])


@router.get("/applications", response_model=StaffApplicationListResponse)
def get_applications(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    application_status: ApplicationStatus | None = Query(default=None, alias="status"),
    student_id: int | None = Query(default=None),
    position_id: UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    return list_applications(
        db,
        page,
        page_size,
        application_status,
        student_id,
        position_id,
    )


@router.get("/applications/{application_id}/resume", response_model=DocumentLink)
def application_resume(
    application_id: UUID,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    return resume_link(db, application_id)


async def _finish(db, current_user, http_request, result, notice, action: str, **details):
    """Mail the student after the change is saved, then write the audit row."""
    if notice is not None:
        result.email_sent = await get_email_service().send_notice(*notice)
    record_audit(
        db,
        current_user,
        http_request,
        action,
        target_type="student_application",
        target_id=result.application_id,
        details={**details, "status": result.status, "email_sent": result.email_sent},
    )
    return result


@router.patch(
    "/applications/{application_id}/interview",
    response_model=StaffApplicationResponse,
)
async def set_interview(
    application_id: UUID,
    data: InterviewScheduleRequest,
    http_request: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    result, notice = schedule_interview(db, current_user, application_id, data)
    return await _finish(db, current_user, http_request, result, notice, "application.interview")


@router.post(
    "/applications/{application_id}/interview-result",
    response_model=StaffApplicationResponse,
)
async def set_interview_result(
    application_id: UUID,
    data: InterviewResultRequest,
    http_request: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_permission(PERM_APPLICATION_DECIDE)),
):
    result, notice = record_interview_result(db, current_user, application_id, data.passed)
    return await _finish(db, current_user, http_request, result, notice, "application.interview_result")


@router.post(
    "/applications/{application_id}/offer",
    response_model=StaffApplicationResponse,
)
async def set_offered(
    application_id: UUID,
    http_request: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_permission(PERM_APPLICATION_DECIDE)),
):
    result, notice = offer_placement(db, current_user, application_id)
    return await _finish(db, current_user, http_request, result, notice, "application.offer")


@router.post(
    "/applications/{application_id}/not-chosen",
    response_model=StaffApplicationResponse,
)
async def set_not_chosen(
    application_id: UUID,
    http_request: Request,
    data: NotChosenRequest | None = None,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_permission(PERM_APPLICATION_DECIDE)),
):
    reason = data.reason if data else None
    result, notice = record_not_chosen(db, current_user, application_id, reason)
    return await _finish(
        db, current_user, http_request, result, notice, "application.not_chosen", reason=result.rejection_reason
    )


@router.post(
    "/applications/{application_id}/step-back",
    response_model=StaffApplicationResponse,
)
async def set_step_back(
    application_id: UUID,
    data: StepBackRequest,
    http_request: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_permission(PERM_APPLICATION_DECIDE)),
):
    result, notice, previous = step_back_application(db, current_user, application_id)
    return await _finish(
        db, current_user, http_request, result, notice, "application.step_back",
        **{"from": previous, "reason": data.reason},
    )


@router.patch(
    "/applications/{application_id}/dates",
    response_model=StaffApplicationResponse,
)
async def set_dates(
    application_id: UUID,
    data: PlacementDatesRequest,
    http_request: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_permission(PERM_APPLICATION_DECIDE)),
):
    result, old = set_placement_dates(db, current_user, application_id, data.start_date, data.end_date)
    return await _finish(
        db, current_user, http_request, result, None, "application.dates",
        old=old, new={"start_date": data.start_date.isoformat(), "end_date": data.end_date.isoformat()},
    )


@router.post(
    "/applications/{application_id}/cancel-placement",
    response_model=StaffApplicationResponse,
)
async def set_cancelled(
    application_id: UUID,
    data: CancelPlacementRequest,
    http_request: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_permission(PERM_APPLICATION_DECIDE)),
):
    result, notice = cancel_placement(db, current_user, application_id, data.reason)
    return await _finish(
        db, current_user, http_request, result, notice, "application.cancel_placement", reason=data.reason
    )


@router.get("/application-settings", response_model=ApplicationSettings)
def read_settings(db: Session = Depends(get_db), current_user: dict = Depends(require_role("staff"))):
    return get_application_settings(db)


@router.put("/application-settings", response_model=ApplicationSettings)
def write_settings(
    data: ApplicationSettings,
    http_request: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    result, changes = set_application_settings(db, current_user, data)
    record_audit(
        db,
        current_user,
        http_request,
        "cwie_settings.max_concurrent_applications",
        target_type="cwie_settings",
        details=changes,
    )
    return result
