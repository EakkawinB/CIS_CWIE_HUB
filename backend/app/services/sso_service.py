"""
KMUTNB ICIT SSO client (OAuth 2.0 authorization-code flow).

Flow
----
1. The browser asks ``GET /auth/sso/authorize`` for the authorization URL.
2. ICIT SSO authenticates the user and redirects the browser to
   ``GET /auth/sso/callback?code=...&state=...``.
3. Only the backend exchanges the code for an access token and reads the
   profile, because only the backend holds the client secret.

Endpoints (verified against KMUTNB SSO deployments):

    {base}/auth/authorize      -> authorization endpoint
    {base}/auth/token          -> token endpoint (form-urlencoded, Basic auth)
    {base}/resources/userinfo  -> user profile (Bearer token)

Only the Python standard library is used here, so adding SSO does not add a
runtime dependency to ``requirements.txt``.
"""

import base64
import json
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, List

from app.config import settings

DEFAULT_BASE_URL = "https://sso.kmutnb.ac.th"
DEFAULT_SCOPES = "openid profile email student_info personnel_info"
REQUEST_TIMEOUT_SECONDS = 15

# Domains the university issues addresses on. Used only as a fallback when the
# userinfo response has no ``email`` claim.
EMAIL_DOMAIN_FALLBACKS = (
    "@email.kmutnb.ac.th",
    "@mail.kmutnb.ac.th",
    "@sci.kmutnb.ac.th",
    "@kmutnb.ac.th",
)


class SSOError(Exception):
    """Raised when the SSO provider is unreachable or answers with an error."""

    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------


def base_url() -> str:
    return (settings.KMUTNB_SSO_BASE_URL or DEFAULT_BASE_URL).rstrip("/")


def authorization_endpoint() -> str:
    return f"{base_url()}/auth/authorize"


def token_endpoint() -> str:
    return f"{base_url()}/auth/token"


def userinfo_endpoint() -> str:
    return f"{base_url()}/resources/userinfo"


def missing_configuration() -> List[str]:
    """Names of the settings that must be filled in before SSO can be used."""
    missing: List[str] = []
    if not settings.KMUTNB_SSO_CLIENT_ID:
        missing.append("KMUTNB_SSO_CLIENT_ID")
    if not settings.KMUTNB_SSO_CLIENT_SECRET:
        missing.append("KMUTNB_SSO_CLIENT_SECRET")
    if not settings.KMUTNB_SSO_REDIRECT_URI:
        missing.append("KMUTNB_SSO_REDIRECT_URI")
    return missing


def is_enabled() -> bool:
    return bool(settings.KMUTNB_SSO_LOGIN_ENABLED) and not missing_configuration()


def authorization_url(state: str) -> str:
    """Build the URL the browser must navigate to in order to sign in."""
    parameters = {
        "response_type": "code",
        "client_id": settings.KMUTNB_SSO_CLIENT_ID or "",
        "redirect_uri": settings.KMUTNB_SSO_REDIRECT_URI or "",
        "scope": settings.KMUTNB_SSO_SCOPES or DEFAULT_SCOPES,
        "state": state,
    }
    if settings.KMUTNB_SSO_ACCESS_TYPE:
        parameters["access_type"] = settings.KMUTNB_SSO_ACCESS_TYPE

    return f"{authorization_endpoint()}?{urllib.parse.urlencode(parameters)}"


# ---------------------------------------------------------------------------
# HTTP helpers (standard library only)
# ---------------------------------------------------------------------------


def _read_body(response: Any) -> str:
    return response.read().decode("utf-8", "replace")


def _error_detail(raw_body: str) -> str:
    try:
        payload = json.loads(raw_body)
    except ValueError:
        return raw_body.strip()[:200]
    if isinstance(payload, dict):
        return str(
            payload.get("error_description")
            or payload.get("error")
            or raw_body[:200]
        )
    return raw_body[:200]


def _post_form(
    url: str, data: Dict[str, str], headers: Dict[str, str]
) -> Dict[str, Any]:
    body = urllib.parse.urlencode(data).encode("utf-8")
    request = urllib.request.Request(url, data=body, method="POST", headers=headers)

    try:
        with urllib.request.urlopen(
            request, timeout=REQUEST_TIMEOUT_SECONDS
        ) as response:
            raw_body = _read_body(response)
    except urllib.error.HTTPError as exc:
        detail = _error_detail(_read_body(exc))
        raise SSOError(
            f"KMUTNB SSO token endpoint returned HTTP {exc.code}: {detail}"
        ) from exc
    except urllib.error.URLError as exc:
        raise SSOError(
            f"Cannot reach the KMUTNB SSO token endpoint: {exc.reason}"
        ) from exc
    except TimeoutError as exc:
        raise SSOError("The KMUTNB SSO token endpoint timed out") from exc

    try:
        payload = json.loads(raw_body)
    except ValueError as exc:
        raise SSOError(
            "The KMUTNB SSO token endpoint returned a non-JSON body"
        ) from exc

    if not isinstance(payload, dict):
        raise SSOError("The KMUTNB SSO token endpoint returned an unexpected payload")
    return payload


def _get_json(url: str, headers: Dict[str, str]) -> Dict[str, Any]:
    request = urllib.request.Request(url, method="GET", headers=headers)

    try:
        with urllib.request.urlopen(
            request, timeout=REQUEST_TIMEOUT_SECONDS
        ) as response:
            raw_body = _read_body(response)
    except urllib.error.HTTPError as exc:
        detail = _error_detail(_read_body(exc))
        raise SSOError(
            f"KMUTNB SSO userinfo endpoint returned HTTP {exc.code}: {detail}"
        ) from exc
    except urllib.error.URLError as exc:
        raise SSOError(
            f"Cannot reach the KMUTNB SSO userinfo endpoint: {exc.reason}"
        ) from exc
    except TimeoutError as exc:
        raise SSOError("The KMUTNB SSO userinfo endpoint timed out") from exc

    try:
        payload = json.loads(raw_body)
    except ValueError as exc:
        raise SSOError(
            "The KMUTNB SSO userinfo endpoint returned a non-JSON body"
        ) from exc

    if not isinstance(payload, dict):
        raise SSOError("The KMUTNB SSO userinfo endpoint returned an unexpected payload")
    return payload


# ---------------------------------------------------------------------------
# OAuth steps
# ---------------------------------------------------------------------------


def exchange_code_for_token(code: str) -> Dict[str, Any]:
    """Trade the authorization code for an SSO access token."""
    client_id = settings.KMUTNB_SSO_CLIENT_ID or ""
    client_secret = settings.KMUTNB_SSO_CLIENT_SECRET or ""
    credentials = base64.b64encode(
        f"{client_id}:{client_secret}".encode("utf-8")
    ).decode("ascii")

    data = {
        "grant_type": "authorization_code",
        "code": code,
        "redirect_uri": settings.KMUTNB_SSO_REDIRECT_URI or "",
    }
    if settings.KMUTNB_SSO_ACCESS_TYPE:
        data["access_type"] = settings.KMUTNB_SSO_ACCESS_TYPE

    payload = _post_form(
        token_endpoint(),
        data,
        {
            "Authorization": f"Basic {credentials}",
            "Content-Type": "application/x-www-form-urlencoded",
            "Accept": "application/json",
        },
    )

    # Some providers answer 200 with an OAuth error body.
    if payload.get("error"):
        raise SSOError(str(payload.get("error_description") or payload.get("error")))
    if not payload.get("access_token"):
        raise SSOError("The KMUTNB SSO token response did not include an access_token")

    return payload


def fetch_user_info(access_token: str) -> Dict[str, Any]:
    """Read the signed-in user's profile from the SSO userinfo endpoint."""
    return _get_json(
        userinfo_endpoint(),
        {
            "Authorization": f"Bearer {access_token}",
            "Accept": "application/json",
        },
    )


# ---------------------------------------------------------------------------
# Profile mapping
# ---------------------------------------------------------------------------


def read_string(value: Any) -> str | None:
    if isinstance(value, str) and value.strip():
        return value.strip()
    return None


def account_type(user_info: Dict[str, Any]) -> str | None:
    """``student`` / ``personnel`` as reported by ICIT."""
    return read_string(
        user_info.get("kmutnb_account_type") or user_info.get("account_type")
    )


def display_name(user_info: Dict[str, Any]) -> str | None:
    return read_string(user_info.get("name") or user_info.get("display_name"))


def student_code(user_info: Dict[str, Any]) -> str | None:
    student_info = (
        user_info.get("kmutnb_student_info") or user_info.get("student_info") or {}
    )
    if isinstance(student_info, dict):
        return read_string(
            student_info.get("student_code")
            or student_info.get("student_id")
            or student_info.get("usercode")
        )
    return None


def candidate_emails(user_info: Dict[str, Any]) -> List[str]:
    """
    Every email address that could match ``public.users.email``, most reliable
    first. ICIT sometimes omits ``email`` and only returns a username, so the
    university domains are tried as a fallback.
    """
    candidates: List[str] = []

    def add(value: Any) -> None:
        text = read_string(value)
        if not text:
            return
        for variant in (text, text.lower()):
            if variant not in candidates:
                candidates.append(variant)

    add(user_info.get("email"))

    username = read_string(
        user_info.get("preferred_username") or user_info.get("username")
    )
    if username:
        if "@" in username:
            add(username)
        else:
            for domain in EMAIL_DOMAIN_FALLBACKS:
                add(f"{username}{domain}")

    return candidates

