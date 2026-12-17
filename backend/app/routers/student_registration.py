"""R3: the signed-in student's registration form."""

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from sqlalchemy.orm import Session

from app.core.dependencies import require_role
from app.database import get_db
from app.schemas.student_registration import MyRegistration
from app.services import student_registration_service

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
def submit_my_registration(
    # The role and CSRF checks run before the body is looked at.
    current_user: dict = Depends(require_role("student")),
    _: None = Depends(_only_the_form_fields),
    gpax: str = Form(..., max_length=10),
    earned_credits: str = Form(..., max_length=10),
    transcript: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    return student_registration_service.submit_registration(
        db,
        current_user,
        gpax=gpax,
        earned_credits=earned_credits,
        transcript=transcript,
    )
