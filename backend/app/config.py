from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator, model_validator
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

    # R25: the public registration form takes an upload from anyone. A whole class
    # may share one campus address, so the network budget is the wider one.
    REGISTRATION_IP_LIMIT: int = Field(default=30, ge=1, le=10000)
    REGISTRATION_IP_WINDOW_SECONDS: int = Field(default=600, ge=60, le=86400)
    REGISTRATION_EMAIL_LIMIT: int = Field(default=5, ge=1, le=1000)
    REGISTRATION_EMAIL_WINDOW_SECONDS: int = Field(default=3600, ge=60, le=86400)

    # Sessions (R13, R23): an HttpOnly cookie carries a signed token that is
    # tied to a user_sessions row and a Redis idle key. Idle = no request for
    # this long; absolute = the hard limit from the moment of login, which a
    # role switch does not extend.
    SESSION_IDLE_SECONDS: int = Field(default=1800, ge=60, le=86400)
    SESSION_ABSOLUTE_SECONDS: int = Field(default=28800, ge=300, le=604800)
    SESSION_COOKIE_NAME: str = "cwie_session"
    # Readable by the page so it can copy the value into X-CSRF-Token.
    CSRF_COOKIE_NAME: str = "cwie_csrf"
    # Browsers treat http://localhost as secure, so Secure stays on in dev.
    COOKIE_SECURE: bool = True
    COOKIE_SAMESITE: Literal["lax", "strict", "none"] = "lax"
    COOKIE_DOMAIN: str | None = None
    # Tokens issued before module 2b carry no jti and cannot be revoked.
    # Nothing issues them any more and they have expired, so this is off by
    # default; it exists only so an old token can be accepted deliberately.
    AUTH_LEGACY_TOKENS_ENABLED: bool = False

    # Which environment this process runs in. Only "local" may enable the dev
    # login; anything else (including the default) is treated as real.
    APP_ENV: str = "production"
    # Pick-any-seeded-user login for development (R11). Refused at startup
    # unless APP_ENV is exactly "local".
    DEV_LOGIN_ENABLED: bool = False

    # Addresses students, advisors, staff and admins must use (R11). Mentors
    # may use any address. Comma separated; overridable by env.
    ALLOWED_EMAIL_DOMAINS: str = "email.kmutnb.ac.th,kmutnb.ac.th,sci.kmutnb.ac.th"
    # E-mail OTP for university roles (everyone except mentors). Admin can
    # turn it off to force SSO (R12); setting this back to true in the
    # environment is the break-glass way to re-enable it without the UI.
    OTP_INTERNAL_ENABLED: bool = True

    RESEND_API_KEY: str | None = None
    RESEND_FROM_EMAIL: str | None = None

    # Supabase Storage (resume / registration transcript uploads).
    SUPABASE_URL: str | None = None
    SUPABASE_SECRET_KEY: str | None = None
    SUPABASE_STORAGE_BUCKET: str | None = None
    # Company logos only, and the one public bucket (R29).
    SUPABASE_LOGO_BUCKET: str = "logos"

    FRONTEND_URL: str | None = None

    # Largest request body of any route. 26 MB leaves room for the 25 MB exam
    # documents (R12); raise it if Admin raises the upload limit past that.
    MAX_REQUEST_BODY_MB: int = Field(default=26, ge=1, le=1100)

    # POST /registrations takes an upload from anyone. It stays off until the
    # signed-in registration form of module 3 replaces it.
    PUBLIC_REGISTRATION_ENABLED: bool = False

    # A student confirming a placement waits for the documents of module 5 (R32).
    PLACEMENT_CONFIRM_ENABLED: bool = False

    # How long an emailed mentor invitation link works (R5).
    MENTOR_INVITATION_DAYS: int = Field(default=7, ge=1, le=90)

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
    # R11: person_key is requested, pid (citizen id) never is.
    KMUTNB_SSO_SCOPES: str = "openid profile email person_key student_info personnel_info"
    KMUTNB_SSO_ACCESS_TYPE: str = "offline"
    # R11 asks for id_token verification. The provider docs describe an
    # id_token but their token-response sample omits it; set this to false only
    # after seeing a live response without one.
    SSO_REQUIRE_ID_TOKEN: bool = True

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

    @model_validator(mode="after")
    def _dev_login_only_in_local(self):
        """The app must not start with the dev login on outside local (R11)."""
        if self.DEV_LOGIN_ENABLED and self.APP_ENV != "local":
            raise ValueError(
                "DEV_LOGIN_ENABLED=true is allowed only when APP_ENV=local"
            )
        return self

    class Config:
        env_file = BASE_DIR / ".env"
        extra = "ignore"


settings = Settings()