"""Co-op visits (module 7). One router for every role's side of them.

Report text is never written to the audit log: admins read the log and may not read reports.
"""

from uuid import UUID

from fastapi import APIRouter, Depends, File, Request, Response, UploadFile
from sqlalchemy.orm import Session

from app.core.dependencies import require_permission, require_role
from app.core.rbac import (
    PERM_ADVISOR_COOP_VISITS_MANAGE,
    PERM_ADVISOR_COOP_VISITS_READ,
    PERM_MENTOR_COOP_VISITS_READ,
    PERM_STUDENT_COOP_VISITS_READ,
    PERM_STUDENT_COOP_VISITS_RESPOND,
)
from app.database import get_db
from app.schemas.coop_visit import (
    AdvisorStudentVisits,
    AdvisorVisit,
    MentorStudentVisits,
    RescheduleRequest,
    SeenAppointment,
    StudentVisit,
    StudentVisits,
    VisitCancel,
    VisitChange,
    VisitFile,
    VisitReport,
    VisitSchedule,
    VisitVersion,
    VisitWindows,
)
from app.schemas.student_document import DocumentLink
from app.schemas.weekly_diary import ReopenRequest
from app.services import coop_visit_service
from app.services.audit_service import record_audit
from app.services.email_service import get_email_service


router = APIRouter(tags=["Cooperative Visits"])

async def _send(notices) -> int:
    """Mail after saving; returns how many did not go out."""
    failed = 0
    for notice in notices:
        failed += not await get_email_service().send_notice(*notice)
    return failed


def _audit(db, current_user, request, action: str, visit_id, **details) -> None:
    record_audit(db, current_user, request, action, target_type="coop_visit", target_id=visit_id,
                 details=details)


# -- advisor ------------------------------------------------------------------


@router.get("/advisors/me/visits", response_model=list[AdvisorStudentVisits])
def advisor_visits(current_user=Depends(require_permission(PERM_ADVISOR_COOP_VISITS_READ)),
                   db: Session = Depends(get_db)):
    return coop_visit_service.list_for_advisor(db, current_user)


@router.post("/advisors/me/internships/{internship_id}/visits", response_model=AdvisorVisit, status_code=201)
async def schedule_visit(internship_id: UUID, data: VisitSchedule, http_request: Request,
                         current_user=Depends(require_permission(PERM_ADVISOR_COOP_VISITS_MANAGE)),
                         db: Session = Depends(get_db)):
    result, notices = coop_visit_service.schedule(db, current_user, internship_id, data)
    result.email_failed = bool(await _send(notices))
    _audit(db, current_user, http_request, "visit.schedule", result.visit_id,
           internship_id=str(internship_id), round_no=result.round_no, visit_at=result.visit_at.isoformat(),
           location=result.location, outside_window_reason=result.outside_window_reason,
           email_failed=result.email_failed)
    return result


@router.patch("/advisors/me/visits/{visit_id}", response_model=AdvisorVisit)
async def change_visit(visit_id: UUID, data: VisitChange, http_request: Request,
                       current_user=Depends(require_permission(PERM_ADVISOR_COOP_VISITS_MANAGE)),
                       db: Session = Depends(get_db)):
    result, notices, old = coop_visit_service.change(db, current_user, visit_id, data)
    result.email_failed = bool(await _send(notices))
    _audit(db, current_user, http_request, "visit.change", visit_id, old=old,
           new={"visit_at": result.visit_at.isoformat(), "location": result.location},
           outside_window_reason=result.outside_window_reason, email_failed=result.email_failed)
    return result


@router.post("/advisors/me/visits/{visit_id}/cancel", response_model=AdvisorVisit)
async def cancel_visit(visit_id: UUID, data: VisitCancel, http_request: Request,
                       current_user=Depends(require_permission(PERM_ADVISOR_COOP_VISITS_MANAGE)),
                       db: Session = Depends(get_db)):
    result, notices, reason = coop_visit_service.cancel(db, current_user, visit_id, data, data.reason)
    result.email_failed = bool(await _send(notices))
    _audit(db, current_user, http_request, "visit.cancel", visit_id, round_no=result.round_no,
           reason=reason, email_failed=result.email_failed)
    return result


@router.post("/advisors/me/visits/{visit_id}/keep-date", response_model=AdvisorVisit)
def keep_visit_date(visit_id: UUID, data: VisitVersion, http_request: Request,
                    current_user=Depends(require_permission(PERM_ADVISOR_COOP_VISITS_MANAGE)),
                    db: Session = Depends(get_db)):
    result = coop_visit_service.keep_date(db, current_user, visit_id, data)
    _audit(db, current_user, http_request, "visit.keep_date", visit_id, round_no=result.round_no)
    return result


@router.put("/advisors/me/visits/{visit_id}/report", response_model=AdvisorVisit)
def save_visit_report(visit_id: UUID, data: VisitReport, http_request: Request,
                      current_user=Depends(require_permission(PERM_ADVISOR_COOP_VISITS_MANAGE)),
                      db: Session = Depends(get_db)):
    """A draft. Audited only when staff had reopened a sent report (R12)."""
    result, reopened, changed = coop_visit_service.save_report(db, current_user, visit_id, data, send=False)
    if reopened and changed:
        _audit(db, current_user, http_request, "visit.report.edit", visit_id, fields=changed)
    return result


@router.post("/advisors/me/visits/{visit_id}/report/submit", response_model=AdvisorVisit)
def send_visit_report(visit_id: UUID, data: VisitReport, http_request: Request,
                      current_user=Depends(require_permission(PERM_ADVISOR_COOP_VISITS_MANAGE)),
                      db: Session = Depends(get_db)):
    result, reopened, changed = coop_visit_service.save_report(db, current_user, visit_id, data, send=True)
    _audit(db, current_user, http_request, "visit.report.submit", visit_id, round_no=result.round_no,
           edited=changed if reopened else [])
    return result


@router.post("/advisors/me/visits/{visit_id}/files", response_model=VisitFile, status_code=201)
def attach_visit_file(visit_id: UUID, http_request: Request, file: UploadFile = File(...),
                      current_user=Depends(require_permission(PERM_ADVISOR_COOP_VISITS_MANAGE)),
                      db: Session = Depends(get_db)):
    result, reopened = coop_visit_service.add_file(db, current_user, visit_id, file)
    if reopened:
        _audit(db, current_user, http_request, "visit.report.edit", visit_id, added_file=str(result.file_id))
    return result


@router.delete("/advisors/me/visits/{visit_id}/files/{file_id}", status_code=204)
def remove_visit_file(visit_id: UUID, file_id: UUID, http_request: Request,
                      current_user=Depends(require_permission(PERM_ADVISOR_COOP_VISITS_MANAGE)),
                      db: Session = Depends(get_db)):
    if coop_visit_service.remove_file(db, current_user, visit_id, file_id):
        _audit(db, current_user, http_request, "visit.report.edit", visit_id, removed_file=str(file_id))
    return Response(status_code=204)


@router.get("/advisors/me/visit-files/{file_id}", response_model=DocumentLink)
def advisor_visit_file(file_id: UUID,
                       current_user=Depends(require_permission(PERM_ADVISOR_COOP_VISITS_READ)),
                       db: Session = Depends(get_db)):
    return coop_visit_service.advisor_file(db, current_user, file_id)


# -- student ------------------------------------------------------------------


@router.get("/students/me/visits", response_model=StudentVisits)
def my_visits(current_user=Depends(require_permission(PERM_STUDENT_COOP_VISITS_READ)), db: Session = Depends(get_db)):
    return coop_visit_service.my_visits(db, current_user)


@router.post("/students/me/visits/{visit_id}/acknowledge", response_model=StudentVisit)
def acknowledge_visit(visit_id: UUID, data: SeenAppointment, http_request: Request,
                      current_user=Depends(require_permission(PERM_STUDENT_COOP_VISITS_RESPOND)),
                      db: Session = Depends(get_db)):
    result, first_time = coop_visit_service.acknowledge(db, current_user, visit_id, data)
    if first_time:
        _audit(db, current_user, http_request, "visit.acknowledge", visit_id, round_no=result.round_no)
    return result


@router.post("/students/me/visits/{visit_id}/reschedule-request", response_model=StudentVisit)
async def request_visit_reschedule(visit_id: UUID, data: RescheduleRequest, http_request: Request,
                                   current_user=Depends(require_permission(PERM_STUDENT_COOP_VISITS_RESPOND)),
                                   db: Session = Depends(get_db)):
    result, notices = coop_visit_service.request_reschedule(db, current_user, visit_id, data)
    failed = await _send(notices)
    _audit(db, current_user, http_request, "visit.reschedule_request", visit_id, round_no=result.round_no,
           email_failed=bool(failed))
    return result


# -- mentor -------------------------------------------------------------------


@router.get("/mentors/me/visits", response_model=list[MentorStudentVisits])
def mentor_visits(current_user=Depends(require_permission(PERM_MENTOR_COOP_VISITS_READ)),
                  db: Session = Depends(get_db)):
    return coop_visit_service.list_for_mentor(db, current_user)


# -- department staff ---------------------------------------------------------


@router.get("/staffs/visits", response_model=list[AdvisorStudentVisits])
def staff_visits(current_user=Depends(require_role("staff")), db: Session = Depends(get_db)):
    return coop_visit_service.list_for_staff(db)


@router.post("/staffs/visits/{visit_id}/reopen", response_model=AdvisorVisit)
def reopen_visit_report(visit_id: UUID, data: ReopenRequest, http_request: Request,
                        current_user=Depends(require_role("staff")), db: Session = Depends(get_db)):
    result, reason = coop_visit_service.reopen(db, visit_id, data.reason)
    _audit(db, current_user, http_request, "visit.reopen", visit_id, reason=reason)
    return result


@router.get("/staffs/visit-files/{file_id}", response_model=DocumentLink)
def staff_visit_file(file_id: UUID, current_user=Depends(require_role("staff")), db: Session = Depends(get_db)):
    return coop_visit_service.staff_file(db, file_id)


@router.get("/staffs/visit-settings", response_model=VisitWindows)
def read_visit_windows(current_user=Depends(require_role("staff")), db: Session = Depends(get_db)):
    return coop_visit_service.get_windows(db)


@router.put("/staffs/visit-settings", response_model=VisitWindows)
def write_visit_windows(data: VisitWindows, http_request: Request,
                        current_user=Depends(require_role("staff")), db: Session = Depends(get_db)):
    result, changes = coop_visit_service.set_windows(db, data)
    record_audit(db, current_user, http_request, "cwie_settings.visit_windows",
                 target_type="cwie_settings", details=changes)
    return result
