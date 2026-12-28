"""R18: 3 OTP requests per 5 minutes, the 4th locks requests for 5 minutes;
5 wrong tries cancel the code and lock for 10 minutes; the sign-in screen is
told how many requests / tries are left, and when to warn.
"""
import asyncio
import unittest
from unittest.mock import AsyncMock, MagicMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.config import Settings, settings
from app.core.rate_limit import (
    RateLimitBackendUnavailable,
    RedisBurstLockLimiter,
)
from app.database import get_db
from app.routers import auth as auth_router
from app.services import otp_service
from app.services.email_service import EmailService
from tests.fake_redis import FakeRedis


def _run(coro):
    return asyncio.run(coro)


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


class BurstLockLimiterTests(unittest.TestCase):
    def setUp(self):
        self.clock = Clock()
        self.redis = FakeRedis(clock=self.clock)
        self.limiter = RedisBurstLockLimiter(3, 300, 300, "t")

    def _hit(self, key="a@x.com"):
        return _run(self.limiter.hit(key, client=self.redis))

    def test_three_allowed_with_remaining_counts(self):
        decisions = [self._hit() for _ in range(3)]
        self.assertEqual([d.allowed for d in decisions], [True, True, True])
        self.assertEqual([d.remaining for d in decisions], [2, 1, 0])
        self.assertTrue(all(d.retry_after is None for d in decisions))

    def test_fourth_locks_for_the_full_lock_time(self):
        for _ in range(3):
            self._hit()
        fourth = self._hit()
        self.assertFalse(fourth.allowed)
        self.assertEqual(fourth.retry_after, 300)
        self.assertEqual(fourth.remaining, 0)

    def test_lock_counts_from_the_fourth_request_not_the_first(self):
        for _ in range(3):
            self._hit()
        self.clock.now += 200  # still inside the 5-minute window
        self.assertEqual(self._hit().retry_after, 300)
        self.clock.now += 299
        self.assertFalse(self._hit().allowed)
        self.clock.now += 2
        self.assertTrue(self._hit().allowed)

    def test_requests_while_locked_are_not_counted(self):
        for _ in range(4):
            self._hit()
        self.clock.now += 100
        locked = self._hit()
        self.assertEqual(locked.retry_after, 200)

    def test_window_expiry_resets_the_count(self):
        self._hit()
        self._hit()
        self.clock.now += 301
        self.assertEqual(self._hit().remaining, 2)

    def test_keys_are_independent(self):
        for _ in range(4):
            self._hit("a@x.com")
        self.assertTrue(self._hit("b@x.com").allowed)

    def test_redis_error_fails_closed(self):
        with self.assertRaises(RateLimitBackendUnavailable):
            _run(self.limiter.hit("k", client=FakeRedis(fail=True)))


class ConfigTests(unittest.TestCase):
    def test_defaults(self):
        fields = Settings.model_fields
        self.assertEqual(fields["OTP_REQUEST_LIMIT"].default, 3)
        self.assertEqual(fields["OTP_REQUEST_WINDOW_SECONDS"].default, 300)
        self.assertEqual(fields["OTP_REQUEST_LOCK_SECONDS"].default, 300)
        self.assertEqual(fields["OTP_FAIL_LIMIT"].default, 5)
        self.assertEqual(fields["OTP_REQUEST_WARN_AT"].default, 1)
        self.assertEqual(fields["OTP_FAIL_WARN_AT"].default, 2)

    def test_service_uses_the_configured_fail_limit(self):
        self.assertEqual(otp_service.OTP_FAIL_LIMIT, settings.OTP_FAIL_LIMIT)


class RouterBase(unittest.TestCase):
    def setUp(self):
        self.app = FastAPI()
        self.app.include_router(auth_router.router)

        def override_get_db():
            yield MagicMock()

        self.app.dependency_overrides[get_db] = override_get_db
        self.client = TestClient(self.app)
        self.addCleanup(self.app.dependency_overrides.pop, get_db, None)
        self.clock = Clock()
        self.redis = FakeRedis(clock=self.clock)
        for target in ("app.core.rate_limit.get_redis", "app.services.otp_service.get_redis"):
            p = patch(target, new=AsyncMock(return_value=self.redis))
            p.start()
            self.addCleanup(p.stop)
        self.sent = []

        class _Mail:
            async def send_otp_email(_s, *a):
                return True

            async def send_lockout_email(_s, *a):
                return True

        p = patch.object(otp_service, "get_email_service", return_value=_Mail())
        p.start()
        self.addCleanup(p.stop)

    def post(self, path, payload):
        return self.client.post(path, json=payload)


class RequestOtpLimitTests(RouterBase):
    def _request(self, email):
        return self.post("/auth/request-otp", {"email": email})

    def test_counts_and_warning_on_each_request(self):
        with patch.object(auth_router, "_lookup_role", return_value=None):
            bodies = []
            for _ in range(3):
                response = self._request("ghost@example.com")
                self.assertEqual(response.status_code, 200, response.text)
                bodies.append(response.json())
        self.assertEqual([b["requests_remaining"] for b in bodies], [2, 1, 0])
        self.assertEqual([b["request_warning"] for b in bodies], [False, True, True])

    def test_fourth_request_is_locked_for_five_minutes(self):
        with patch.object(auth_router, "_lookup_role", return_value=None):
            for _ in range(3):
                self._request("ghost@example.com")
            locked = self._request("ghost@example.com")
            self.clock.now += 299
            still = self._request("ghost@example.com")
            self.clock.now += 2
            again = self._request("ghost@example.com")
        self.assertEqual(locked.status_code, 429, locked.text)
        self.assertEqual(locked.headers["Retry-After"], "300")
        self.assertEqual(still.status_code, 429)
        self.assertEqual(again.status_code, 200, again.text)

    def test_known_and_unknown_emails_get_the_same_numbers(self):
        create = AsyncMock(return_value="123456")
        shapes = {}
        for name, role in (("known@example.com", ("student", "1")), ("ghost@example.com", None)):
            with (
                patch.object(auth_router, "_lookup_role", return_value=role),
                patch.object(auth_router, "create_otp", new=create),
            ):
                body = self._request(name).json()
            shapes[name] = (set(body), body["requests_remaining"], body["request_warning"])
        self.assertEqual(shapes["known@example.com"], shapes["ghost@example.com"])


class VerifyOtpAttemptsTests(RouterBase):
    def _verify(self, email, otp="000000"):
        return self.post("/auth/verify-otp", {"email": email, "otp": otp})

    def _wrong_codes(self, email, role):
        with patch.object(auth_router, "_lookup_role", return_value=role):
            return [self._verify(email) for _ in range(5)]

    def test_wrong_code_reports_tries_left_and_warns_at_two(self):
        responses = self._wrong_codes("known@example.com", ("student", "1"))
        first_four = responses[:4]
        self.assertEqual([r.status_code for r in first_four], [400] * 4)
        self.assertEqual([r.json()["attempts_remaining"] for r in first_four], [4, 3, 2, 1])
        self.assertEqual([r.json()["attempts_warning"] for r in first_four], [False, False, True, True])
        self.assertEqual(first_four[0].json()["detail"], auth_router._OTP_INVALID_MESSAGE)
        self.assertEqual(responses[4].status_code, 429)
        self.assertEqual(responses[4].headers["Retry-After"], str(otp_service.OTP_LOCK_TTL))

    def test_unknown_email_gets_the_same_numbers(self):
        known = self._wrong_codes("known@example.com", ("student", "1"))
        self.redis.data.clear()
        unknown = self._wrong_codes("ghost@example.com", None)

        def view(responses):
            return [
                (r.status_code, r.json().get("attempts_remaining"), r.json().get("attempts_warning"))
                for r in responses
            ]

        self.assertEqual(view(known), view(unknown))


class InvalidateOtpTests(unittest.TestCase):
    def setUp(self):
        self.clock = Clock()
        self.redis = FakeRedis(clock=self.clock)
        for target in ("get_redis",):
            p = patch.object(otp_service, target, new=AsyncMock(return_value=self.redis))
            p.start()
            self.addCleanup(p.stop)

        class _Mail:
            async def send_lockout_email(_s, *a):
                return True

        p = patch.object(otp_service, "get_email_service", return_value=_Mail())
        p.start()
        self.addCleanup(p.stop)

    def test_five_wrong_tries_cancel_the_code(self):
        _run(self.redis.setex("otp:student:a@example.com", 300, "123456"))
        for _ in range(4):
            self.assertFalse(_run(otp_service.verify_otp("a@example.com", "student", "000000", "1.1.1.1")))
        self.assertIn("otp:student:a@example.com", self.redis.data)
        with self.assertRaises(otp_service.OTPLockedError):
            _run(otp_service.verify_otp("a@example.com", "student", "000000", "1.1.1.1"))
        self.assertNotIn("otp:student:a@example.com", self.redis.data)

    def test_the_cancelled_code_stays_dead_after_the_lock_ends(self):
        _run(self.redis.setex("otp:student:a@example.com", 3600, "123456"))
        for _ in range(4):
            _run(otp_service.verify_otp("a@example.com", "student", "000000", "1.1.1.1"))
        with self.assertRaises(otp_service.OTPLockedError):
            _run(otp_service.verify_otp("a@example.com", "student", "000000", "1.1.1.1"))
        self.clock.now += otp_service.OTP_LOCK_TTL + 1
        self.assertFalse(_run(otp_service.verify_otp("a@example.com", "student", "123456", "1.1.1.1")))

    def test_attempts_remaining_helper(self):
        self.assertEqual(_run(otp_service.get_attempts_remaining("a@example.com", "1.1.1.1")), 5)
        _run(otp_service.verify_otp("a@example.com", "student", "000000", "1.1.1.1"))
        self.assertEqual(_run(otp_service.get_attempts_remaining("a@example.com", "1.1.1.1")), 4)


class LockoutEmailTests(unittest.TestCase):
    def test_email_names_the_configured_number_of_tries(self):
        with patch.object(settings, "OTP_FAIL_LIMIT", 7):
            _, html_body, text_body = EmailService()._create_lockout_email("a@email.kmutnb.ac.th", "student")
        self.assertIn("ผิด 7 ครั้ง", html_body)
        self.assertIn("ผิด 7 ครั้ง", text_body)


if __name__ == "__main__":
    unittest.main()
