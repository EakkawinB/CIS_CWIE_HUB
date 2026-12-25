"""Which web origins may call the API with the session cookie."""

from urllib.parse import urlsplit

_LOCAL_HOSTS = ("localhost", "127.0.0.1")
_DEV_ORIGINS = [f"http://{host}:{port}" for host in _LOCAL_HOSTS for port in (3000, 3001)]


def allowed_origins(settings) -> list[str]:
    """The frontend's own origin; localhost only on a developer's machine."""
    frontend = (settings.FRONTEND_URL or "").rstrip("/")
    local = settings.APP_ENV == "local" or urlsplit(frontend).hostname in _LOCAL_HOSTS
    origins = list(_DEV_ORIGINS) if local else []
    if frontend and frontend not in origins:
        origins.append(frontend)
    return origins
