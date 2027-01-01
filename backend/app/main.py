from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from app.config import settings
from app.core.body_limit import MaxBodySizeMiddleware
from app.core.cors import allowed_origins
from app.core.redis import connect_redis, disconnect_redis

from app import models
from app.routers import (
    auth,
    dev_login,
    profile,
    statistics,
    student,
    advisor,
    mentor,
    mentor_invitation,
    staff,
    company,
    job_field,
    company_proposal,
    position,
    application,
    document,
    student_document,
    advisor_assignment,
    staff_application,
    registration,
    staff_registration,
    registration_review,
    student_registration,
    admin,
    weekly_diary,
    coop_visit,
    evaluation,
    exam,
    grading,
    examination,
    announcement,
    system,
    backup,
    sso,
    public,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    # Plain ASCII on purpose: a Windows console with a non-UTF-8 code page
    # (e.g. cp874) raises UnicodeEncodeError and aborts startup.
    print(f"[startup] {settings.APP_NAME} v{settings.APP_VERSION}")
    await connect_redis()
    yield
    # Shutdown
    print("[shutdown] stopping")
    await disconnect_redis()


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    lifespan=lifespan,
    description="CIS CWIE Hub - Cooperative and Work-Integrated Education Management System",
    docs_url="/docs" if settings.DOCS_ENABLED else None,
    redoc_url="/redoc" if settings.DOCS_ENABLED else None,
    openapi_url="/openapi.json" if settings.DOCS_ENABLED else None,
)


# Added before CORS so that CORS wraps it and the 413 still carries its headers.
app.add_middleware(MaxBodySizeMiddleware, max_bytes=settings.MAX_REQUEST_BODY_MB * 1024 * 1024)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins(settings),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["X-Total-Count", "X-Page", "X-Page-Size", "Retry-After"],
    max_age=3600,  # Cache preflight requests for 1 hour
)


@app.get("/")
def root():
    """Root endpoint - returns API information"""
    return {
        "message": "CIS CWIE Hub",
        "version": settings.APP_VERSION,
        "status": "running",
        "docs": "/docs" if settings.DOCS_ENABLED else None,
        "redoc": "/redoc" if settings.DOCS_ENABLED else None,
    }


@app.get("/health")
async def health_check():
    """Health check endpoint.

    Redis is reported, not fatal: the API can still serve read-only routes
    while Redis is down, so the endpoint stays 200 and monitors read the
    ``redis`` field (``ok`` / ``down``).
    """
    import asyncio

    from app.core import redis as redis_module

    redis_status = "down"
    client = redis_module.redis_client
    if client is not None:
        try:
            await asyncio.wait_for(
                client.ping(), timeout=settings.REDIS_HEALTH_TIMEOUT
            )
            redis_status = "ok"
        except Exception:
            redis_status = "down"

    return {
        "status": "running",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "redis": redis_status,
    }


# Include routers
app.include_router(auth.router)
app.include_router(sso.router)
app.include_router(dev_login.router)
app.include_router(profile.router)
app.include_router(statistics.router)
app.include_router(student.router)
app.include_router(advisor.router)
app.include_router(mentor.router)
app.include_router(staff.router)
app.include_router(company.router)
app.include_router(position.router)
app.include_router(job_field.router)
app.include_router(company_proposal.router)
app.include_router(application.router)
app.include_router(staff_application.router)
app.include_router(document.router)
app.include_router(student_document.router)
app.include_router(advisor_assignment.router)
app.include_router(mentor_invitation.router)
# The old public upload is off (module 3 replaced it): not mounted, so nothing reads its form.
if settings.PUBLIC_REGISTRATION_ENABLED:
    app.include_router(registration.router)
app.include_router(staff_registration.router)
app.include_router(student_registration.router)
app.include_router(registration_review.router)
app.include_router(registration_review.window_router)
app.include_router(admin.router)
app.include_router(weekly_diary.router)
app.include_router(coop_visit.router)
app.include_router(examination.router)
app.include_router(exam.router)
app.include_router(grading.router)
app.include_router(evaluation.router)
app.include_router(announcement.router)
app.include_router(system.router)
app.include_router(backup.router)
app.include_router(public.router)