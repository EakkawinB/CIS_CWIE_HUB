"""S3: an attacker's wrong OTPs must not lock the real owner out."""

import asyncio
import unittest
from unittest.mock import AsyncMock, patch

from app.services import otp_service
from tests.fake_redis import FakeRedis

EMAIL = "victim@example.com"


def _run(coro):
    return asyncio.run(coro)


class _Mail:
    def __init__(self):
        self.lockouts = []

    async def send_lockout_email(self, email, role):
        self.lockouts.append(email)
        return True


class OtpLockoutScopeTests(unittest.TestCase):
    def setUp(self):
        self.redis = FakeRedis()
        self.mail = _Mail()
        for p in (
            patch.object(otp_service, "get_redis", new=AsyncMock(return_value=self.redis)),
            patch.object(otp_service, "get_email_service", return_value=self.mail),
        ):
            p.start()
            self.addCleanup(p.stop)

    def _wrong(self, ip, times):
        locked = False
        for _ in range(times):
            try:
                _run(otp_service.verify_otp(EMAIL, "student", "000000", client_ip=ip))
            except otp_service.OTPLockedError:
                locked = True
        return locked

    def _issue(self, otp="123456"):
        _run(self.redis.setex(otp_service._key(EMAIL, "student"), 180, otp_service.hash_otp(otp)))

    def test_attacker_ip_is_locked_but_owner_ip_is_not(self):
        self.assertTrue(self._wrong("203.0.113.9", 5))
        self.assertGreater(_run(otp_service.get_lock_ttl(EMAIL, "203.0.113.9")), 0)
        self.assertEqual(_run(otp_service.get_lock_ttl(EMAIL, "198.51.100.7")), 0)

        self._issue()
        ok = _run(
            otp_service.verify_otp(EMAIL, "student", "123456", client_ip="198.51.100.7")
        )
        self.assertTrue(ok)

    def test_locked_ip_cannot_use_correct_otp(self):
        self._wrong("203.0.113.9", 5)
        self._issue()
        with self.assertRaises(otp_service.OTPLockedError):
            _run(otp_service.verify_otp(EMAIL, "student", "123456", client_ip="203.0.113.9"))

    def test_distributed_guessing_triggers_email_wide_lock(self):
        for i in range(otp_service.OTP_GLOBAL_FAIL_LIMIT):
            try:
                _run(
                    otp_service.verify_otp(
                        EMAIL, "student", "000000", client_ip=f"10.0.{i // 250}.{i % 250}"
                    )
                )
            except otp_service.OTPLockedError:
                pass
        self.assertGreater(_run(otp_service.get_lock_ttl(EMAIL, "198.51.100.7")), 0)

    def test_one_lockout_email_per_window_across_ips(self):
        self._wrong("203.0.113.9", 5)
        self._wrong("203.0.113.10", 5)
        self.assertEqual(len(self.mail.lockouts), 1)

    def test_unknown_email_failures_are_scoped_the_same_way(self):
        for _ in range(5):
            _run(otp_service.record_failed_attempt("ghost@example.com", "203.0.113.9"))
        self.assertGreater(
            _run(otp_service.get_lock_ttl("ghost@example.com", "203.0.113.9")), 0
        )
        self.assertEqual(
            _run(otp_service.get_lock_ttl("ghost@example.com", "198.51.100.7")), 0
        )

    def test_clear_lockout_removes_every_scope(self):
        self._wrong("203.0.113.9", 5)
        self._wrong("203.0.113.10", 3)
        _run(otp_service.clear_lockout(EMAIL))
        self.assertEqual(_run(otp_service.get_lock_ttl(EMAIL, "203.0.113.9")), 0)
        leftovers = [k for k in self.redis.data if EMAIL in k]
        self.assertEqual(leftovers, [])
