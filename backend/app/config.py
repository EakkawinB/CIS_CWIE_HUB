from pathlib import Path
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

    RESEND_API_KEY: str | None = None
    RESEND_FROM_EMAIL: str | None = None

    # Supabase Storage (resume / registration transcript uploads).
    SUPABASE_URL: str | None = None
    SUPABASE_SECRET_KEY: str | None = None
    SUPABASE_STORAGE_BUCKET: str | None = None

    FRONTEND_URL: str | None = None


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


    class Config:
        env_file = BASE_DIR / ".env"
        extra = "ignore"


settings = Settings()