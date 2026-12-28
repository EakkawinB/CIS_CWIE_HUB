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
import hashlib
import json
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, List

from jose import JWTError, jwt

from app.config import settings
from app.core import email_domains

DEFAULT_BASE_URL = "https://sso.kmutnb.ac.th"
DEFAULT_SCOPES = "openid profile email person_key student_info personnel_info"
JWKS_TTL_SECONDS = 3600
_jwks_cache: Dict[str, Any] = {"keys": None, "fetched_at": 0.0}
REQUEST_TIMEOUT_SECONDS = 15

# Domains the university issues addresses on. Used only as a fallback when the
# userinfo response has no ``email`` claim.
# The domains come from ALLOWED_EMAIL_DOMAINS (R11, R23 point 9).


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


def issuer() -> str:
    return base_url()


def jwks_uri() -> str:
    return f"{base_url()}/.well-known/jwks.json"


def scopes() -> str:
    """The scopes to ask for (R11).

    ``openid`` and ``person_key`` are always included, so an older value in
    the environment cannot drop them; ``pid`` (citizen id, not stored by us)
    is always removed.
    """
    configured = (settings.KMUTNB_SSO_SCOPES or DEFAULT_SCOPES).split()
    wanted = [scope for scope in configured if scope != "pid"]
    for required in ("openid", "person_key"):
        if required not in wanted:
            wanted.append(required)
    return " ".join(wanted)


def new_state() -> str:
    return secrets.token_urlsafe(32)


def new_nonce() -> str:
    return secrets.token_urlsafe(24)


def new_code_verifier() -> str:
    """RFC 7636 verifier: 64 URL-safe characters."""
    return secrets.token_urlsafe(48)


def pkce_challenge(verifier: str) -> str:
    """S256 challenge: BASE64URL(SHA256(verifier)) without padding."""
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


def authorization_url(state: str, nonce: str, code_challenge: str) -> str:
    """Build the URL the browser must navigate to in order to sign in."""
    parameters = {
        "response_type": "code",
        "client_id": settings.KMUTNB_SSO_CLIENT_ID or "",
        "redirect_uri": settings.KMUTNB_SSO_REDIRECT_URI or "",
        "scope": scopes(),
        "state": state,
        "nonce": nonce,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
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


def exchange_code_for_token(code: str, code_verifier: str) -> Dict[str, Any]:
    """Trade the authorization code (plus the PKCE verifier) for tokens."""
    client_id = settings.KMUTNB_SSO_CLIENT_ID or ""
    client_secret = settings.KMUTNB_SSO_CLIENT_SECRET or ""
    credentials = base64.b64encode(
        f"{client_id}:{client_secret}".encode("utf-8")
    ).decode("ascii")

    data = {
        "grant_type": "authorization_code",
        "code": code,
        "redirect_uri": settings.KMUTNB_SSO_REDIRECT_URI or "",
        "code_verifier": code_verifier,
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
# id_token (OpenID Connect, RS256 via the provider's JWKS)
# ---------------------------------------------------------------------------


def _jwks_keys(force: bool = False) -> List[Dict[str, Any]]:
    now = time.time()
    cached = _jwks_cache.get("keys")
    fresh = now - float(_jwks_cache.get("fetched_at") or 0.0) < JWKS_TTL_SECONDS
    if cached is not None and fresh and not force:
        return cached
    payload = _get_json(jwks_uri(), {"Accept": "application/json"})
    keys = payload.get("keys")
    if not isinstance(keys, list):
        raise SSOError("The KMUTNB SSO key set has no keys")
    _jwks_cache["keys"] = keys
    _jwks_cache["fetched_at"] = now
    return keys


def _find_key(kid: str | None, keys: List[Dict[str, Any]]) -> Dict[str, Any] | None:
    for key in keys:
        if isinstance(key, dict) and key.get("kid") == kid:
            return key
    if kid is None and len(keys) == 1 and isinstance(keys[0], dict):
        return keys[0]
    return None


def verify_id_token(token: str, expected_nonce: str) -> Dict[str, Any]:
    """Check signature (RS256 only), issuer, audience, expiry and nonce.

    Raises :class:`SSOError` for anything wrong; the caller treats that as an
    invalid sign-in, never as a provider outage.
    """
    try:
        header = jwt.get_unverified_header(token)
    except JWTError as exc:
        raise SSOError("The id_token is not a valid JWT") from exc
    if header.get("alg") != "RS256":
        raise SSOError("The id_token is not signed with RS256")

    kid = header.get("kid")
    key = _find_key(kid, _jwks_keys())
    if key is None:
        # A rotated key: look once more at the provider's current key set.
        key = _find_key(kid, _jwks_keys(force=True))
    if key is None:
        raise SSOError("The id_token was signed with an unknown key")

    try:
        claims = jwt.decode(
            token,
            key,
            algorithms=["RS256"],
            audience=settings.KMUTNB_SSO_CLIENT_ID,
            issuer=issuer(),
            options={
                "verify_at_hash": False,
                "require_exp": True,
                "require_iss": True,
                "require_aud": True,
            },
        )
    except JWTError as exc:
        raise SSOError(f"The id_token was rejected: {exc}") from exc

    supplied = str(claims.get("nonce") or "")
    if not supplied or not secrets.compare_digest(supplied, expected_nonce):
        raise SSOError("The id_token nonce does not match this sign-in")
    return claims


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


def _section(user_info: Dict[str, Any], *names: str) -> Dict[str, Any]:
    """First dict found under any of ``names`` (null sections are skipped)."""
    for name in names:
        value = user_info.get(name)
        if isinstance(value, dict):
            return value
    return {}


def student_code(user_info: Dict[str, Any]) -> str | None:
    """``stu_code`` of ``student_info`` (null when the REG lookup timed out)."""
    student_info = _section(user_info, "kmutnb_student_info", "student_info")
    return read_string(
        student_info.get("stu_code")
        or student_info.get("student_code")
        or student_info.get("student_id")
    )


def person_key(user_info: Dict[str, Any]) -> str | None:
    """The ICIT person key from either userinfo shape (OIDC or OAuth)."""
    profile = _section(user_info, "profile")
    personnel = _section(user_info, "kmutnb_personnel_info", "personnel_info")
    return read_string(
        user_info.get("kmutnb_person_key")
        or user_info.get("person_key")
        or profile.get("person_key")
        or personnel.get("person_key")
    )


def icit_username(user_info: Dict[str, Any]) -> str | None:
    profile = _section(user_info, "profile")
    return read_string(
        user_info.get("preferred_username")
        or user_info.get("username")
        or profile.get("username")
    )


def subjects(user_info: Dict[str, Any]) -> set[str]:
    """Identifiers the userinfo offers that an id_token ``sub`` may equal."""
    profile = _section(user_info, "profile")
    found = {
        read_string(user_info.get("sub")),
        read_string(user_info.get("preferred_username")),
        read_string(user_info.get("username")),
        read_string(profile.get("username")),
    }
    return {value for value in found if value}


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
    add(_section(user_info, "profile").get("email"))

    username = icit_username(user_info)
    if username:
        if "@" in username:
            add(username)
        else:
            for domain in email_domains.allowed_domains():
                add(f"{username}@{domain}")

    return candidates

