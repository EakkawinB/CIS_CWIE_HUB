"""Exams (module 8a). One router for every role's side of the timetable."""

from uuid import UUID

from fastapi import APIRouter, Depends, File, Request, Response, UploadFile
from sqlalchemy.orm import Session

from app.core.dependencies import require_permission
from app.core.identity import get_staff_for_user
from app.core.rbac import (
    PERM_ADVISOR_EXAMINATIONS_READ,
    PERM_EXAM_COMMITTEE,
    PERM_STAFF_EXAMINATIONS_MANAGE,
    PERM_STUDENT_EXAMINATIONS_READ,
    PERM_STUDENT_EXAMINATIONS_SUBMIT,
)
from app.database import get_db
from app.schemas.exam import (
    AdviseeExam, CommitteeChange, ExamFile, MemberSession, Person, Reason, RoomInput, RoomOut, RoundInput,
    RoundOut, SessionChange, SessionCreate, SlotChange, SlotCreate, StaffSession, StudentExam, Unscheduled,
)
from app.schemas.student_document import DocumentLink
from app.services import exam_service
from app.services.audit_service import record_audit
from app.services.email_service import get_email_service

router = APIRouter(tags=["Exams"])

async def _send(notices) -> int:
    """Mail after saving; returns how many did not go out."""
    failed = 0
    for notice in notices:
        failed += not await get_email_service().send_notice(*notice)
    return failed


def _audit(db, current_user, request, action: str, target: str, target_id, **details) -> None:
    record_audit(db, current_user, request, f"exam.{action}", target_type=target, target_id=target_id,
                 details=details or None)


# -- staff --------------------------------------------------------------------


@router.get("/staffs/exam/rooms", response_model=list[RoomOut])
def rooms(current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)), db: Session = Depends(get_db)):
    return exam_service.list_rooms(db)


@router.post("/staffs/exam/rooms", response_model=RoomOut, status_code=201)
def add_room(data: RoomInput, request: Request, current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)), db: Session = Depends(get_db)):
    room = exam_service.save_room(db, data)
    _audit(db, current_user, request, "room_create", "exam_room", room.room_id, room_code=room.room_code)
    return room


@router.put("/staffs/exam/rooms/{room_id}", response_model=RoomOut)
def change_room(room_id: UUID, data: RoomInput, request: Request, current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
                db: Session = Depends(get_db)):
    room = exam_service.save_room(db, data, room_id)
    _audit(db, current_user, request, "room_update", "exam_room", room_id, room=data.model_dump(mode="json"))
    return room


@router.get("/staffs/exam/rounds", response_model=list[RoundOut])
def rounds(current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)), db: Session = Depends(get_db)):
    return exam_service.list_rounds(db)


@router.post("/staffs/exam/rounds", response_model=RoundOut, status_code=201)
def add_round(data: RoundInput, request: Request, current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)), db: Session = Depends(get_db)):
    row = exam_service.save_round(db, data)
    _audit(db, current_user, request, "round_create", "exam_round", row.round_id, **data.model_dump())
    return row


@router.put("/staffs/exam/rounds/{round_id}", response_model=RoundOut)
def change_round(round_id: UUID, data: RoundInput, request: Request, current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
                 db: Session = Depends(get_db)):
    row = exam_service.save_round(db, data, round_id)
    _audit(db, current_user, request, "round_update", "exam_round", round_id, **data.model_dump())
    return row


@router.delete("/staffs/exam/rounds/{round_id}", status_code=204)
def remove_round(round_id: UUID, request: Request, current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)), db: Session = Depends(get_db)):
    exam_service.delete_round(db, round_id)
    _audit(db, current_user, request, "round_delete", "exam_round", round_id)
    return Response(status_code=204)


@router.get("/staffs/exam/rounds/{round_id}/unscheduled", response_model=list[Unscheduled])
def unscheduled(round_id: UUID, current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)), db: Session = Depends(get_db)):
    return exam_service.unscheduled(db, round_id)


@router.get("/staffs/exam/people", response_model=list[Person])
def people(current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)), db: Session = Depends(get_db)):
    return exam_service.list_people(db)


@router.get("/staffs/exam/sessions", response_model=list[StaffSession])
def sessions(current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)), db: Session = Depends(get_db)):
    return exam_service.list_sessions(db)


@router.post("/staffs/exam/sessions", response_model=StaffSession, status_code=201)
def add_session(data: SessionCreate, request: Request, current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
                db: Session = Depends(get_db)):
    result = exam_service.create_session(db, data)
    _audit(db, current_user, request, "session_create", "exam_session", result.session_id,
           **data.model_dump(mode="json"))
    return result


@router.put("/staffs/exam/sessions/{session_id}", response_model=StaffSession)
async def change_session(session_id: UUID, data: SessionChange, request: Request, current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
                         db: Session = Depends(get_db)):
    result, notices, old = exam_service.update_session(db, session_id, data)
    _audit(db, current_user, request, "session_update", "exam_session", session_id,
           old=old, **data.model_dump(mode="json", exclude={"updated_at"}))
    result.email_failed = await _send(notices)
    return result


@router.put("/staffs/exam/sessions/{session_id}/committee", response_model=StaffSession)
async def change_committee(session_id: UUID, data: CommitteeChange, request: Request,
                           current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)), db: Session = Depends(get_db)):
    actor = get_staff_for_user(db, current_user).user_id
    result, notices, details = exam_service.change_committee(db, session_id, data, actor)
    _audit(db, current_user, request, "committee_change", "exam_session", session_id, **details)
    result.email_failed = await _send(notices)
    return result


@router.post("/staffs/exam/sessions/{session_id}/publish", response_model=StaffSession)
async def publish(session_id: UUID, request: Request, current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)), db: Session = Depends(get_db)):
    result, notices = exam_service.publish(db, session_id)
    _audit(db, current_user, request, "session_publish", "exam_session", session_id)
    result.email_failed = await _send(notices)
    return result


@router.post("/staffs/exam/sessions/{session_id}/cancel", response_model=StaffSession | None)
async def cancel_session(session_id: UUID, data: Reason, request: Request, current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
                         db: Session = Depends(get_db)):
    result, notices, reason = exam_service.cancel_session(db, session_id, data.reason)
    _audit(db, current_user, request, "session_cancel" if result else "session_delete", "exam_session",
           session_id, reason=reason)
    if result:
        result.email_failed = await _send(notices)
    return result


@router.post("/staffs/exam/sessions/{session_id}/slots", response_model=StaffSession, status_code=201)
async def add_slot(session_id: UUID, data: SlotCreate, request: Request, current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
                   db: Session = Depends(get_db)):
    result, notices, slot_id = exam_service.create_slot(db, session_id, data)
    _audit(db, current_user, request, "slot_create", "exam_slot", slot_id, **data.model_dump(mode="json"))
    result.email_failed = await _send(notices)
    return result


@router.put("/staffs/exam/slots/{slot_id}", response_model=StaffSession)
async def change_slot(slot_id: UUID, data: SlotChange, request: Request, current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
                      db: Session = Depends(get_db)):
    result, notices, old = exam_service.move_slot(db, slot_id, data)
    _audit(db, current_user, request, "slot_update", "exam_slot", slot_id, old=old, **data.model_dump(mode="json"))
    result.email_failed = await _send(notices)
    return result


@router.post("/staffs/exam/slots/{slot_id}/cancel", response_model=StaffSession)
async def cancel_slot(slot_id: UUID, data: Reason, request: Request, current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)),
                      db: Session = Depends(get_db)):
    result, notices, reason = exam_service.cancel_slot(db, slot_id, data.reason)
    _audit(db, current_user, request, "slot_cancel", "exam_slot", slot_id, reason=reason)
    result.email_failed = await _send(notices)
    return result


@router.get("/staffs/exam/documents/{document_id}", response_model=DocumentLink)
def staff_document(document_id: UUID, current_user=Depends(require_permission(PERM_STAFF_EXAMINATIONS_MANAGE)), db: Session = Depends(get_db)):
    return exam_service.staff_link(db, document_id)


# -- students -----------------------------------------------------------------


@router.get("/students/me/exam", response_model=StudentExam)
def my_exam(current_user=Depends(require_permission(PERM_STUDENT_EXAMINATIONS_READ)), db: Session = Depends(get_db)):
    return exam_service.student_exam(db, current_user)


@router.post("/students/me/exam/slots/{slot_id}/documents", response_model=ExamFile, status_code=201)
def hand_in(slot_id: UUID, file: UploadFile = File(...), current_user=Depends(require_permission(PERM_STUDENT_EXAMINATIONS_SUBMIT)),
            db: Session = Depends(get_db)):
    return exam_service.upload_document(db, current_user, slot_id, file)


@router.get("/students/me/exam/documents/{document_id}", response_model=DocumentLink)
def my_document(document_id: UUID, current_user=Depends(require_permission(PERM_STUDENT_EXAMINATIONS_READ)), db: Session = Depends(get_db)):
    return exam_service.student_link(db, current_user, document_id)


@router.delete("/students/me/exam/documents/{document_id}", status_code=204)
def take_back(document_id: UUID, current_user=Depends(require_permission(PERM_STUDENT_EXAMINATIONS_SUBMIT)), db: Session = Depends(get_db)):
    exam_service.delete_document(db, current_user, document_id)
    return Response(status_code=204)


# -- committee and advisor ----------------------------------------------------


@router.get("/exam/committee/sessions", response_model=list[MemberSession])
def committee_sessions(current_user=Depends(require_permission(PERM_EXAM_COMMITTEE)), db: Session = Depends(get_db)):
    return exam_service.member_sessions(db, current_user)


@router.get("/exam/committee/documents/{document_id}", response_model=DocumentLink)
def committee_document(document_id: UUID, current_user=Depends(require_permission(PERM_EXAM_COMMITTEE)), db: Session = Depends(get_db)):
    return exam_service.member_link(db, current_user, document_id)


@router.get("/advisors/me/exams", response_model=list[AdviseeExam])
def advisees(current_user=Depends(require_permission(PERM_ADVISOR_EXAMINATIONS_READ)), db: Session = Depends(get_db)):
    return exam_service.advisee_exams(db, current_user)
