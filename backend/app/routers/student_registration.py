"""R3: the signed-in student's registration form."""

import logging

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.orm import Session

from app.core.dependencies import require_role
from app.database import get_db
from app.schemas.student_registration import MyRegistration
from app.services import session_service, student_registration_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/me/registration", tags=["Registration"])

SENT_FIELDS = {"gpax", "earned_credits", "transcript"}


async def _only_the_form_fields(request: Request) -> None:
    # The name and student ID belong to the roster. Say so instead of ignoring them.
    if set((await request.form()).keys()) - SENT_FIELDS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": "unknown_field", "message": "ส่งได้เฉพาะ GPAX หน่วยกิต และไฟล์ transcript"},
        )


@router.get("", response_model=MyRegistration)
def read_my_registration(
    current_user: dict = Depends(require_role("student")),
    db: Session = Depends(get_db),
):
    return student_registration_service.get_my_registration(db, current_user)


@router.post("", response_model=MyRegistration, status_code=status.HTTP_201_CREATED)
async def submit_my_registration(
    response: Response,
    # The role and CSRF checks run before the body is looked at.
    current_user: dict = Depends(require_role("student")),
    _: None = Depends(_only_the_form_fields),
    gpax: str = Form(..., max_length=10),
    earned_credits: str = Form(..., max_length=10),
    transcript: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    saved = await run_in_threadpool(
        student_registration_service.submit_registration,
        db,
        current_user,
        gpax=gpax,
        earned_credits=earned_credits,
        transcript=transcript,
    )
    # R23 item 23: a waiting student is not signed in. The answer above is all the page needs.
    try:
        if current_user.get("jti"):
            await session_service.revoke_session(db, current_user["jti"])
    except Exception:  # the request is saved; do not report it as failed
        logger.exception("Could not revoke the session after a registration was submitted")
    session_service.clear_session_cookies(response)
    return saved
