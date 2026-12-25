import hashlib
import hmac
import logging
import secrets
import string
from datetime import datetime, timedelta, timezone

from redis.exceptions import RedisError
from fastapi import BackgroundTasks
from sqlalchemy.orm import Session

from app.config import settings
from app.core.redis import RedisUnavailableError, get_redis
from app.models.otp import OTPCode
from app.services.email_service import get_email_service


logger = logging.getLogger(__name__)

OTP_TTL = settings.OTP_TTL_SECONDS  # R18: 5 minutes
OTP_FAIL_LIMIT = settings.OTP_FAIL_LIMIT
OTP_FAIL_WINDOW = 15 * 60
OTP_LOCK_TTL = settings.OTP_LOCK_SECONDS  # R18: 10 minutes
# Failures are counted per (email, client IP) so an attacker cannot lock the
# real owner out from another IP. This ceiling over ALL IPs still caps
# distributed guessing against one email.
OTP_GLOBAL_FAIL_LIMIT = 50
OTP_AUDIT_RETENTION_DAYS = 30

# Atomic compare-and-delete: only a correct OTP is consumed. A wrong attempt
# leaves the code in place so the user still has the full retry budget before
# lockout, while concurrent correct requests cannot both succeed.
_VERIFY_SCRIPT = """
local stored = redis.call('GET', KEYS[1])
if stored == ARGV[1] then
    redis.call('DEL', KEYS[1])
    return 1
end
return 0
"""

# Atomic failure counter: INCR + TTL + EXPIRE in one script, matching the
# rate limiter. The marker is also used by the test fake.
_FAILURE_SCRIPT = """
-- otp-failure-counter
local current = redis.call('INCR', KEYS[1])
local ttl = redis.call('TTL', KEYS[1])
if ttl < 0 then
    redis.call('EXPIRE', KEYS[1], ARGV[1])
    ttl = tonumber(ARGV[1])
end
return {current, ttl}
"""


class EmailDeliveryError(Exception):
    """อีเมล OTP ส่งไม่สำเร็จผ่าน transport ที่ตั้งค่าไว้"""


class OTPLockedError(Exception):
    """บัญชีถูกล็อกชั่วคราวหลังป้อน OTP ผิดครบจำนวน"""

    def __init__(self, retry_after: int) -> None:
        self.retry_after = max(1, int(retry_after))
        super().__init__(f"OTP locked for {self.retry_after} seconds")


def _key(email: str, role: str) -> str:
    return f"otp:{role}:{email}"


def _scope(email: str, client_ip: str | None) -> str:
    """Counter/lock scope: per email+IP, or email-wide when no IP is known."""
    return f"{email}|{client_ip}" if client_ip else email


def _fail_key(scope: str) -> str:
    return f"otp:fail:{scope}"


def _lock_key(scope: str) -> str:
    return f"otp:lock:{scope}"


def _global_fail_key(email: str) -> str:
    return f"otp:gfail:{email}"


def _lock_notified_key(email: str) -> str:
    return f"otp:lock-notified:{email}"


def _audit_hmac_key() -> bytes:
    """Derive a separate audit key from SECRET_KEY (never store the raw key)."""
    return hmac.new(
        settings.SECRET_KEY.encode("utf-8"),
        b"otp-audit-v1",
        hashlib.sha256,
    ).digest()


def hash_otp(otp: str) -> str:
    """Return the HMAC-SHA256 audit hash for an OTP (never the plaintext)."""
    return hmac.new(
        _audit_hmac_key(),
        otp.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def _generate_otp(length: int = 6) -> str:
    return "".join(secrets.choice(string.digits) for _ in range(length))


async def _redis_or_raise():
    """Return the shared Redis client or fail closed with a 503-mappable error."""
    redis = await get_redis()
    if redis is None:
        raise RedisUnavailableError("redis is not connected")
    return redis


async def _single_lock_ttl(redis, scope: str) -> int:
    """Return remaining lock seconds, repairing a lock key without a TTL."""
    ttl = await redis.ttl(_lock_key(scope))
    if ttl is None or ttl < 0:
        if ttl == -1:
            # Key exists but lost its expiry (e.g. process died mid-write).
            await redis.expire(_lock_key(scope), OTP_LOCK_TTL)
            return OTP_LOCK_TTL
        return 0
    return max(1, int(ttl))


async def _lock_ttl(redis, email: str, client_ip: str | None = None) -> int:
    """Remaining lock seconds: the email-wide lock or this IP's own lock."""
    ttl = await _single_lock_ttl(redis, email)
    if client_ip:
        ttl = max(ttl, await _single_lock_ttl(redis, _scope(email, client_ip)))
    return ttl


async def _record_failure(
    redis, email: str, client_ip: str | None = None
) -> int:
    """Count one failed verification; return lock seconds when it locks.

    The counter is per (email, IP), not per role, so an attacker cannot reset
    it by switching roles and cannot lock the real owner out from another IP.
    A second counter over all IPs locks the email itself when guesses are
    spread across many addresses. It is intentionally NOT cleared when a new
    OTP is issued (otherwise 400 vs 429 would reveal whether an email exists);
    only a successful verification clears it. An active lock stays until its
    TTL expires.
    """
    lock_ttl = await _lock_ttl(redis, email, client_ip)
    if lock_ttl:
        return lock_ttl

    scope = _scope(email, client_ip)
    fail_key = _fail_key(scope)
    count, _ttl = await redis.eval(
        _FAILURE_SCRIPT, 1, fail_key, OTP_FAIL_WINDOW
    )
    if int(count) >= OTP_FAIL_LIMIT:
        await redis.set(_lock_key(scope), 1, ex=OTP_LOCK_TTL)
        await redis.delete(fail_key)
        return OTP_LOCK_TTL

    if client_ip:
        gkey = _global_fail_key(email)
        gcount, _ttl = await redis.eval(
            _FAILURE_SCRIPT, 1, gkey, OTP_FAIL_WINDOW
        )
        if int(gcount) >= OTP_GLOBAL_FAIL_LIMIT:
            await redis.set(_lock_key(email), 1, ex=OTP_LOCK_TTL)
            await redis.delete(gkey)
            return OTP_LOCK_TTL
    return 0


async def get_lock_ttl(email: str, client_ip: str | None = None) -> int:
    """Return remaining lock seconds for an email/IP, or 0 when not locked."""
    redis = await _redis_or_raise()
    try:
        return await _lock_ttl(redis, email, client_ip)
    except (RedisError, OSError) as exc:
        raise RedisUnavailableError(str(exc)) from exc


async def get_attempts_remaining(
    email: str, client_ip: str | None = None
) -> int:
    """Wrong tries left before the lockout, for the sign-in screen.

    Reads the same counter ``record_failed_attempt`` and ``verify_otp``
    write, so an email that is not registered shows the same numbers.
    """
    redis = await _redis_or_raise()
    try:
        used = await redis.get(_fail_key(_scope(email, client_ip)))
    except (RedisError, OSError) as exc:
        raise RedisUnavailableError(str(exc)) from exc
    return max(0, OTP_FAIL_LIMIT - int(used or 0))


async def record_failed_attempt(
    email: str, client_ip: str | None = None
) -> int:
    """Record a failed verification for an unknown/ineligible email.

    Counting these too keeps the lockout response uniform and avoids leaking
    whether an email exists. No lockout email is sent because there is no
    confirmed account owner.
    """
    redis = await _redis_or_raise()
    try:
        return await _record_failure(redis, email, client_ip)
    except (RedisError, OSError) as exc:
        raise RedisUnavailableError(str(exc)) from exc


async def create_otp(email: str, role: str, db: Session) -> str:
    """
    สร้าง OTP
    - เก็บใน Redis (primary) TTL 3 นาที
    - บันทึกใน DB (audit log) เป็น HMAC-SHA256 ไม่เก็บ plaintext
    - ส่ง OTP ผ่าน email
    - ไม่ล้างตัวนับ failed verify ที่นี่: การล้างเฉพาะบัญชีจริงจะทำให้
      attacker เทียบ 400 กับ 429 แล้วแยกได้ว่าอีเมลมีอยู่จริงหรือไม่;
      ตัวนับจะถูกล้างเมื่อ verify สำเร็จเท่านั้น
    """
    redis = await _redis_or_raise()
    otp = _generate_otp()

    # เก็บใน Redis (ไม่แตะ fail counter — ดู docstring)
    try:
        await redis.setex(_key(email, role), OTP_TTL, hash_otp(otp))
    except (RedisError, OSError) as exc:
        raise RedisUnavailableError(str(exc)) from exc

    # Audit log: เก็บเฉพาะ hash และลบแถวที่เก่ากว่า 30 วัน
    cutoff = datetime.now(timezone.utc) - timedelta(
        days=OTP_AUDIT_RETENTION_DAYS
    )
    db.query(OTPCode).filter(
        OTPCode.created_at < cutoff
    ).delete(synchronize_session=False)
    record = OTPCode(
        email=email,
        role=role,
        otp=hash_otp(otp),
        expired_at=datetime.now(timezone.utc) + timedelta(seconds=OTP_TTL),
    )
    db.add(record)
    db.commit()

    if not await deliver_otp(email, role, otp):
        raise EmailDeliveryError(
            f"ไม่สามารถส่งอีเมล OTP ไปยัง {email} ผ่าน transport ที่ตั้งค่าไว้"
        )
    return otp


async def deliver_otp(email: str, role: str, otp: str) -> bool:
    """Send a stored code (Resend or SMTP); withdraw that code if sending fails.

    Only this code is removed: a newer one requested meanwhile stays.
    """
    try:
        sent = await get_email_service().send_otp_email(email, otp, role)
    except Exception:
        logger.exception("OTP e-mail could not be sent to %s", email)
        sent = False
    if not sent:
        logger.error("OTP e-mail was not delivered to %s; the code is withdrawn", email)
        try:
            redis = await _redis_or_raise()
            await redis.eval(_VERIFY_SCRIPT, 1, _key(email, role), hash_otp(otp))
        except (RedisUnavailableError, RedisError, OSError):
            logger.warning("Undelivered OTP for %s could not be withdrawn", email)
    return sent


async def verify_otp(
    email: str,
    role: str,
    otp: str,
    client_ip: str | None = None,
    background: BackgroundTasks | None = None,
) -> bool:
    """
    ตรวจสอบ OTP จาก Redis
    - ใช้ Lua compare-and-delete เพื่อให้ใช้ได้ครั้งเดียวแม้มีคำขอพร้อมกัน
      และไม่เผา OTP ทิ้งเมื่อผู้ใช้พิมพ์ผิด
    - ถูกต้อง → ลบ OTP + รีเซ็ตตัวนับผิด/ล็อก
    - ผิด / หมดอายุ → นับ failed 1 ครั้ง; ครบตามกำหนด (OTP_FAIL_LIMIT) →
      ยกเลิก OTP, ล็อก (OTP_LOCK_SECONDS) และส่งอีเมลแจ้งเตือนเจ้าของบัญชี
    """
    redis = await _redis_or_raise()
    lock_ttl = 0
    try:
        lock_ttl = await _lock_ttl(redis, email, client_ip)
        if lock_ttl:
            raise OTPLockedError(lock_ttl)

        matched = await redis.eval(
            _VERIFY_SCRIPT, 1, _key(email, role), hash_otp(otp)
        )
        if matched:
            scope = _scope(email, client_ip)
            await redis.delete(_fail_key(scope))
            await redis.delete(_lock_key(scope))
            await redis.delete(_lock_notified_key(email))
            return True

        lock_ttl = await _record_failure(redis, email, client_ip)
        if lock_ttl:
            # R18: the lockout also cancels the code, so it cannot be used
            # once the lock has ended.
            await redis.delete(_key(email, role))
            if background is not None:
                # Only a real account gets this mail, so sending it before
                # the answer would tell the caller the address exists.
                background.add_task(_send_lockout_notice_once, redis, email, role)
            else:
                await _send_lockout_notice_once(redis, email, role)
    except OTPLockedError:
        raise
    except (RedisError, OSError) as exc:
        raise RedisUnavailableError(str(exc)) from exc

    if lock_ttl:
        raise OTPLockedError(lock_ttl)
    return False


async def _send_lockout_notice_once(
    redis, email: str, role: str
) -> None:
    """Send one lockout email per lock window (SET NX marker).

    The marker has the same TTL as the lock, so a later lock window can notify
    again. If the email fails, the marker stays: a duplicate notification is
    worse than a missed retry, and the lock itself remains active.
    """
    acquired = await redis.set(
        _lock_notified_key(email), 1, ex=OTP_LOCK_TTL, nx=True
    )
    if not acquired:
        return
    await _send_lockout_notice(email, role)


async def _send_lockout_notice(email: str, role: str) -> None:
    """Best-effort security email; a mail failure must not unlock the account."""
    try:
        sent = await get_email_service().send_lockout_email(email, role)
        if not sent:
            logger.warning("Lockout email was not sent to %s", email)
    except Exception:
        logger.exception("Lockout email failed for %s", email)


async def clear_lockout(email: str) -> None:
    """Admin reset: lift counters and locks for an email across every IP."""
    redis = await _redis_or_raise()
    try:
        await redis.delete(
            _fail_key(email),
            _lock_key(email),
            _lock_notified_key(email),
            _global_fail_key(email),
        )
        for prefix in ("otp:fail:", "otp:lock:"):
            async for key in redis.scan_iter(match=f"{prefix}{email}|*"):
                await redis.delete(key)
    except (RedisError, OSError) as exc:
        raise RedisUnavailableError(str(exc)) from exc


async def revoke_otp(email: str, role: str):
    """ยกเลิก OTP ก่อนหมดอายุ เช่น กรณีขอ OTP ใหม่"""
    redis = await _redis_or_raise()
    try:
        await redis.delete(_key(email, role))
    except (RedisError, OSError) as exc:
        raise RedisUnavailableError(str(exc)) from exc
