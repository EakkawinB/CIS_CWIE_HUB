"""R25: the public registration form. No sign-in; limited per network and per e-mail."""

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.orm import Session
from starlette.datastructures import UploadFile

from app.config import settings
from app.core.rate_limit import RateLimitBackendUnavailable, RedisFixedWindowLimiter
from app.database import get_db
from app.schemas.student_registration import RegistrationForm, RegistrationReceipt
from app.services import student_registration_service as service

router = APIRouter(prefix="/public/registration", tags=["Registration"])

TEXT_FIELDS = ("email", "student_code", "first_name", "last_name", "gpax", "earned_credits")
# Room in the request body for the text fields and the multipart boundaries.
_BODY_SLACK = 64 * 1024

_IP_LIMITER = RedisFixedWindowLimiter(
    limit=settings.REGISTRATION_IP_LIMIT,
    window_seconds=settings.REGISTRATION_IP_WINDOW_SECONDS,
    prefix="register:ip",
)
_EMAIL_LIMITER = RedisFixedWindowLimiter(
    limit=settings.REGISTRATION_EMAIL_LIMIT,
    window_seconds=settings.REGISTRATION_EMAIL_WINDOW_SECONDS,
    prefix="register:email",
)


async def _limit(limiter: RedisFixedWindowLimiter, key: str) -> None:
    try:
        retry_after = await limiter.retry_after(key)
    except RateLimitBackendUnavailable as exc:
        # Fail closed: this route writes and uploads for people who are not signed in.
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "unavailable", "message": "ระบบไม่พร้อมใช้งานชั่วคราว กรุณาลองใหม่ภายหลัง"},
        ) from exc
    if retry_after is not None:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={"code": "too_many", "message": "ส่งคำขอบ่อยเกินไป กรุณาลองใหม่ภายหลัง"},
            headers={"Retry-After": str(retry_after)},
        )


@router.get("", response_model=RegistrationForm)
def read_form(db: Session = Depends(get_db)):
    return service.get_form(db)


@router.post("", response_model=RegistrationReceipt, status_code=status.HTTP_201_CREATED)
async def submit_form(request: Request, db: Session = Depends(get_db)):
    await _limit(_IP_LIMITER, request.client.host if request.client else "unknown")
    await run_in_threadpool(service.ensure_open, db)

    # Refuse a huge body before reading it: the form is read into temporary files.
    max_mb = await run_in_threadpool(service.max_upload_mb, db)
    length = request.headers.get("content-length", "")
    if not length.isdigit():
        raise HTTPException(status_code=status.HTTP_411_LENGTH_REQUIRED, detail="Length required")
    if int(length) > max_mb * 1024 * 1024 + _BODY_SLACK:
        raise service.too_large(max_mb)

    async with request.form(max_files=1, max_fields=20) as form:
        if set(form.keys()) - {*TEXT_FIELDS, "transcript"}:
            raise service.invalid("unknown_field", "มีข้อมูลที่ระบบไม่รับ")
        values = {name: form.get(name) for name in TEXT_FIELDS}
        values = {name: value if isinstance(value, str) else "" for name, value in values.items()}
        transcript = form.get("transcript")
        if not isinstance(transcript, UploadFile):
            raise service.invalid("transcript_required", "แนบไฟล์ transcript")

        sent = await run_in_threadpool(service.read_submission, db, transcript=transcript, **values)
    # Counted only once the request is good, so a typing mistake costs nothing.
    await _limit(_EMAIL_LIMITER, sent.email)
    return await run_in_threadpool(service.save_submission, db, sent)
