from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
    status,
)
from pydantic import EmailStr
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.registration import RegistrationCreatedResponse
from app.services.registration_service import (
    MAX_TRANSCRIPT_SIZE,
    create_registration,
)


router = APIRouter(
    prefix="/registrations",
    tags=["Registrations"],
)


async def _read_transcript(transcript: UploadFile) -> bytes:
    content = bytearray()
    while True:
        chunk = await transcript.read(64 * 1024)
        if not chunk:
            break
        content.extend(chunk)
        if len(content) > MAX_TRANSCRIPT_SIZE:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="ไฟล์ transcript ต้องมีขนาดไม่เกิน 5 MB",
            )
    return bytes(content)


@router.post(
    "",
    response_model=RegistrationCreatedResponse,
    status_code=status.HTTP_201_CREATED,
)
async def submit_registration(
    student_code: str = Form(..., min_length=1, max_length=20),
    full_name: str = Form(..., min_length=1, max_length=200),
    email: EmailStr = Form(...),
    declared_gpax: float | None = Form(default=None),
    transcript: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """Public request submission; it does not create an account."""
    content = await _read_transcript(transcript)
    request = create_registration(
        db,
        student_code=student_code,
        full_name=full_name,
        email=str(email),
        declared_gpax=declared_gpax,
        transcript_filename=transcript.filename,
        transcript_content_type=transcript.content_type,
        transcript_content=content,
    )
    return {"request_id": request.request_id, "status": request.status}
