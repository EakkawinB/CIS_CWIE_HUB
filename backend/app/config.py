from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings


BASE_DIR = Path(__file__).resolve().parent.parent



class Settings(BaseSettings):

    APP_NAME: str
    APP_VERSION: str

    DATABASE_URL: str 

    SECRET_KEY: str 
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30

    REDIS_URL: str = "redis://localhost:6379"

    # OTP policy (R18): how long a code lives and how long a lockout lasts.
    # system_settings keeps a copy for the sign-in screen; the bounds match
    # its CHECK constraints.
    OTP_TTL_SECONDS: int = Field(default=300, ge=30, le=3600)
    OTP_LOCK_SECONDS: int = Field(default=600, ge=60, le=86400)
    # Wrong tries before the code is cancelled and the lockout starts.
    OTP_FAIL_LIMIT: int = Field(default=5, ge=1, le=20)
    # Code requests per email: this many in the window, the next one locks
    # further requests for the lock time.
    OTP_REQUEST_LIMIT: int = Field(default=3, ge=1, le=20)
    OTP_REQUEST_WINDOW_SECONDS: int = Field(default=300, ge=30, le=3600)
    OTP_REQUEST_LOCK_SECONDS: int = Field(default=300, ge=30, le=86400)
    # The sign-in screen warns when this many (or fewer) are left.
    OTP_REQUEST_WARN_AT: int = Field(default=1, ge=0, le=20)
    OTP_FAIL_WARN_AT: int = Field(default=2, ge=0, le=20)

    RESEND_API_KEY: str | None = None
    RESEND_FROM_EMAIL: str | None = None

    # Supabase Storage (resume / registration transcript uploads).
    SUPABASE_URL: str | None = None
    SUPABASE_SECRET_KEY: str | None = None
    SUPABASE_STORAGE_BUCKET: str | None = None

    FRONTEND_URL: str | None = None

    # POST /registrations takes an upload from anyone. It stays off until the
    # signed-in registration form of module 3 replaces it.
    PUBLIC_REGISTRATION_ENABLED: bool = False

    # KMUTNB ICIT SSO (OAuth 2.0 authorization-code flow).
    # The client secret stays on the server; the browser only ever sees the
    # authorization URL and the short-lived app JWT handed back by /auth/sso/callback.
    KMUTNB_SSO_LOGIN_ENABLED: bool = True
    KMUTNB_SSO_BASE_URL: str = "https://sso.kmutnb.ac.th"
    KMUTNB_SSO_CLIENT_ID: str | None = None
    KMUTNB_SSO_CLIENT_SECRET: str | None = None
    # Must be registered with ICIT and match exactly what they have on file,
    # e.g. http://localhost:8000/auth/sso/callback
    KMUTNB_SSO_REDIRECT_URI: str | None = None
    KMUTNB_SSO_SCOPES: str = "openid profile email student_info personnel_info"
    KMUTNB_SSO_ACCESS_TYPE: str = "offline"

    # Email transport: "resend" (production) or "smtp" (local dev / Mailpit).
    EMAIL_TRANSPORT: str = "resend"
    SMTP_HOST: str = "localhost"
    SMTP_PORT: int = 1025

    # Redis client hardening (append-only; used by app/core/redis.py).
    REDIS_CONNECT_TIMEOUT: float = 2.0
    REDIS_SOCKET_TIMEOUT: float = 2.0
    REDIS_RETRY_ATTEMPTS: int = 2
    REDIS_RETRY_BACKOFF: float = 0.1
    REDIS_HEALTH_TIMEOUT: float = 0.5

    # Interactive API docs (/docs, /redoc, /openapi.json).
    # Set false in production so the schema is not exposed publicly.
    DOCS_ENABLED: bool = True

    @field_validator("SECRET_KEY")
    @classmethod
    def _validate_secret_key(cls, value: str) -> str:
        """Reject short or placeholder signing keys at startup."""
        if len(value) < 32:
            raise ValueError(
                "SECRET_KEY must be at least 32 characters long"
            )
        lowered = value.lower()
        placeholders = (
            "change-me",
            "changeme",
            "your-secret",
            "secret-key",
            "supersecret",
            "placeholder",
            "password",
            "example",
            "default",
        )
        if any(token in lowered for token in placeholders):
            raise ValueError(
                "SECRET_KEY must not be a placeholder value"
            )
        return value


    class Config:
        env_file = BASE_DIR / ".env"
        extra = "ignore"


settings = Settings()