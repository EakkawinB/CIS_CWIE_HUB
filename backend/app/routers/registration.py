from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Request,
    UploadFile,
    status,
)
from pydantic import EmailStr
from sqlalchemy.orm import Session

from app.core.rate_limit import SlidingWindowLimiter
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


# In-process only: works for a single uvicorn worker and is not shared
# between processes/hosts. Production should add a reverse proxy/WAF (or a
# Redis-backed limiter) as well.
_IP_LIMITER = SlidingWindowLimiter(limit=10, window_seconds=10 * 60)
_STUDENT_CODE_LIMITER = SlidingWindowLimiter(limit=3, window_seconds=60 * 60)


def _enforce_rate_limits(request: Request, student_code: str) -> None:
    client_ip = request.client.host if request.client else "unknown"
    retry_after = _IP_LIMITER.retry_after(client_ip)
    if retry_after is None:
        retry_after = _STUDENT_CODE_LIMITER.retry_after(student_code.strip())
    if retry_after is not None:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="คำขอมากเกินไป กรุณาลองใหม่ภายหลัง",
            headers={"Retry-After": str(retry_after)},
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
    request: Request,
    student_code: str = Form(..., min_length=1, max_length=20),
    full_name: str = Form(..., min_length=1, max_length=200),
    email: EmailStr = Form(...),
    declared_gpax: float | None = Form(default=None),
    transcript: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """Public request submission; it does not create an account."""
    _enforce_rate_limits(request, student_code)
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
