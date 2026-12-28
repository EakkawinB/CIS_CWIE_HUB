"""Weekly diary and timesheet (module 6). One router for every role's weeks."""

from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, File, Query, Request, UploadFile
from sqlalchemy.orm import Session

from app.core.dependencies import require_permission, require_role
from app.core.rbac import (
    PERM_ADVISOR_DIARIES_READ,
    PERM_ADVISOR_DIARIES_REVIEW,
    PERM_MENTOR_TIMESHEETS_READ,
    PERM_MENTOR_TIMESHEETS_REVIEW,
    PERM_STUDENT_DIARIES_READ,
    PERM_STUDENT_DIARIES_SUBMIT,
    PERM_STUDENT_TIMESHEETS_READ,
    PERM_STUDENT_TIMESHEETS_SUBMIT,
)
from app.database import get_db
from app.schemas.student_document import DocumentLink
from app.schemas.timesheet import TimesheetDecision, TimesheetResponse, TimesheetReviewRow, TimesheetSubmit
from app.schemas.weekly_diary import (
    DiaryDecision,
    DiaryDraft,
    DiaryResponse,
    DiaryReviewRow,
    DiarySubmit,
    HoursSettings,
    ReopenRequest,
    WeekStudent,
    WeeksResponse,
)
from app.services import timesheet_service, week_overview_service, weekly_diary_service
from app.services.audit_service import record_audit


router = APIRouter(tags=["Weekly Diaries and Timesheets"])

# -- student ------------------------------------------------------------------


@router.get("/students/me/weeks", response_model=WeeksResponse)
def get_my_weeks(current_user=Depends(require_permission(PERM_STUDENT_DIARIES_READ)),
                 db: Session = Depends(get_db)):
    return week_overview_service.my_weeks(db, current_user)


@router.put("/students/me/weeks/{period_id}/diary", response_model=DiaryResponse)
def save_diary(period_id: UUID, data: DiaryDraft,
               current_user=Depends(require_permission(PERM_STUDENT_DIARIES_SUBMIT)),
               db: Session = Depends(get_db)):
    """Autosave: not audited."""
    return weekly_diary_service.save(db, current_user, period_id, data, send=False)


@router.post("/students/me/weeks/{period_id}/diary/submit", response_model=DiaryResponse)
def send_diary(period_id: UUID, data: DiarySubmit, http_request: Request,
               current_user=Depends(require_permission(PERM_STUDENT_DIARIES_SUBMIT)),
               db: Session = Depends(get_db)):
    result = weekly_diary_service.save(db, current_user, period_id, data, send=True)
    record_audit(db, current_user, http_request, "diary.submit", target_type="weekly_diary",
                 target_id=result.diary_id, details={"period_id": str(period_id), "late": result.late})
    return result


@router.put("/students/me/weeks/{period_id}/timesheet", response_model=TimesheetResponse)
def attach_timesheet(period_id: UUID, file: UploadFile = File(...),
                     current_user=Depends(require_permission(PERM_STUDENT_TIMESHEETS_SUBMIT)),
                     db: Session = Depends(get_db)):
    return timesheet_service.attach(db, current_user, period_id, file)


@router.post("/students/me/weeks/{period_id}/timesheet/submit", response_model=TimesheetResponse)
def send_timesheet(period_id: UUID, data: TimesheetSubmit, http_request: Request,
                   current_user=Depends(require_permission(PERM_STUDENT_TIMESHEETS_SUBMIT)),
                   db: Session = Depends(get_db)):
    result = timesheet_service.send(db, current_user, period_id, data.reported_hours)
    record_audit(db, current_user, http_request, "timesheet.submit", target_type="timesheet",
                 target_id=result.timesheet_id,
                 details={"reported_hours": result.reported_hours, "late": result.late})
    return result


@router.get("/students/me/timesheets/{timesheet_id}/file", response_model=DocumentLink)
def my_timesheet_file(timesheet_id: UUID,
                      current_user=Depends(require_permission(PERM_STUDENT_TIMESHEETS_READ)),
                      db: Session = Depends(get_db)):
    return timesheet_service.my_file(db, current_user, timesheet_id)


# -- advisor ------------------------------------------------------------------


@router.get("/advisors/me/diaries", response_model=list[DiaryReviewRow])
def get_advisor_diaries(
    status_filter: Literal["submitted", "acknowledged", "returned"] | None = Query(default=None, alias="status"),
    current_user=Depends(require_permission(PERM_ADVISOR_DIARIES_READ)),
    db: Session = Depends(get_db),
):
    return weekly_diary_service.list_for_advisor(db, current_user, status_filter)


@router.patch("/advisors/me/diaries/{diary_id}", response_model=DiaryResponse)
def review_diary(diary_id: UUID, data: DiaryDecision, http_request: Request,
                 current_user=Depends(require_permission(PERM_ADVISOR_DIARIES_REVIEW)),
                 db: Session = Depends(get_db)):
    result, student_id = weekly_diary_service.review(db, current_user, diary_id, data)
    record_audit(db, current_user, http_request, "diary.review", target_type="weekly_diary",
                 target_id=result.diary_id, details={"student_id": student_id, "status": result.status, "reason": result.review_note})
    return result


# -- mentor -------------------------------------------------------------------


@router.get("/mentors/me/timesheets", response_model=list[TimesheetReviewRow])
def get_mentor_timesheets(
    status_filter: Literal["submitted", "approved", "revision_requested"] | None = Query(
        default=None, alias="status"),
    current_user=Depends(require_permission(PERM_MENTOR_TIMESHEETS_READ)),
    db: Session = Depends(get_db),
):
    return timesheet_service.list_for_mentor(db, current_user, status_filter)


@router.patch("/mentors/me/timesheets/{timesheet_id}", response_model=TimesheetResponse)
def review_timesheet(timesheet_id: UUID, data: TimesheetDecision, http_request: Request,
                     current_user=Depends(require_permission(PERM_MENTOR_TIMESHEETS_REVIEW)),
                     db: Session = Depends(get_db)):
    result, student_id = timesheet_service.review(db, current_user, timesheet_id, data)
    record_audit(db, current_user, http_request, "timesheet.review", target_type="timesheet",
                 target_id=result.timesheet_id,
                 details={"student_id": student_id, "status": result.status,
                          "reported_hours": result.reported_hours, "approved_hours": result.approved_hours,
                          "reason": result.review_note})
    return result


@router.get("/mentors/me/timesheets/{timesheet_id}/file", response_model=DocumentLink)
def mentor_timesheet_file(timesheet_id: UUID,
                          current_user=Depends(require_permission(PERM_MENTOR_TIMESHEETS_READ)),
                          db: Session = Depends(get_db)):
    return timesheet_service.mentor_file(db, current_user, timesheet_id)


# -- department staff ----------------------------------------------------------


@router.get("/staffs/timesheets/{timesheet_id}/file", response_model=DocumentLink)
def staff_timesheet_file(timesheet_id: UUID, current_user=Depends(require_role("staff")),
                         db: Session = Depends(get_db)):
    return timesheet_service.staff_file(db, timesheet_id)


@router.post("/staffs/timesheets/{timesheet_id}/reopen", response_model=TimesheetResponse)
def reopen_timesheet(timesheet_id: UUID, data: ReopenRequest, http_request: Request,
                     current_user=Depends(require_role("staff")), db: Session = Depends(get_db)):
    result, reason, old = timesheet_service.reopen(db, timesheet_id, data.reason)
    record_audit(db, current_user, http_request, "timesheet.reopen", target_type="timesheet",
                 target_id=result.timesheet_id, details={"old_approved_hours": old, "reason": reason})
    return result


@router.post("/staffs/diaries/{diary_id}/reopen", response_model=DiaryResponse)
def reopen_diary(diary_id: UUID, data: ReopenRequest, http_request: Request,
                 current_user=Depends(require_role("staff")), db: Session = Depends(get_db)):
    result, reason = weekly_diary_service.reopen(db, diary_id, data.reason)
    record_audit(db, current_user, http_request, "diary.reopen", target_type="weekly_diary",
                 target_id=result.diary_id, details={"reason": reason})
    return result


@router.get("/staffs/weeks/students", response_model=list[WeekStudent])
def staff_week_students(current_user=Depends(require_role("staff")), db: Session = Depends(get_db)):
    return week_overview_service.placed_students(db)


@router.get("/staffs/students/{student_id}/weeks", response_model=WeeksResponse)
def staff_student_weeks(student_id: int, current_user=Depends(require_role("staff")),
                        db: Session = Depends(get_db)):
    return week_overview_service.student_weeks(db, student_id)


@router.get("/staffs/hours-settings", response_model=HoursSettings)
def read_hours_settings(current_user=Depends(require_role("staff")), db: Session = Depends(get_db)):
    return week_overview_service.get_hours_settings(db)


@router.put("/staffs/hours-settings", response_model=HoursSettings)
def write_hours_settings(data: HoursSettings, http_request: Request,
                         current_user=Depends(require_role("staff")), db: Session = Depends(get_db)):
    result, changes = week_overview_service.set_hours_settings(db, current_user, data)
    record_audit(db, current_user, http_request, "cwie_settings.min_total_hours",
                 target_type="cwie_settings", details=changes)
    return result
