"""Offline tests for Redis-backed rate limiting, OTP fail-closed handling
and the Redis field of /health.

No real Redis, database or network is used: counters live in ``FakeRedis``.
"""

import asyncio
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from app.core.rate_limit import (
    RateLimitBackendUnavailable,
    RedisFixedWindowLimiter,
)
from app.core.redis import RedisUnavailableError
from app.database import get_db
from app.routers import auth as auth_router
from app.routers import registration as registration_router
from app.services import otp_service
from tests.fake_redis import FakeRedis


def _run(coro):
    return asyncio.run(coro)


class RedisLimiterTests(unittest.TestCase):
    def test_allows_limit_then_returns_retry_after(self):
        fake = FakeRedis(clock=lambda: 1000.0)
        limiter = RedisFixedWindowLimiter(2, 60, "test")

        self.assertIsNone(_run(limiter.retry_after("k", client=fake)))
        self.assertIsNone(_run(limiter.retry_after("k", client=fake)))
        self.assertEqual(_run(limiter.retry_after("k", client=fake)), 60)

    def test_keys_are_independent(self):
        fake = FakeRedis(clock=lambda: 1000.0)
        limiter = RedisFixedWindowLimiter(1, 60, "test")

        self.assertIsNone(_run(limiter.retry_after("a", client=fake)))
        self.assertIsNone(_run(limiter.retry_after("b", client=fake)))
        self.assertEqual(_run(limiter.retry_after("a", client=fake)), 60)

    def test_concurrent_calls_share_the_limit(self):
        fake = FakeRedis(clock=lambda: 1000.0)
        limiter = RedisFixedWindowLimiter(10, 60, "test")

        async def _run_all():
            return await asyncio.gather(
                *[
                    limiter.retry_after("k", client=fake)
                    for _ in range(20)
                ]
            )

        results = _run(_run_all())
        self.assertEqual(results.count(None), 10)
        self.assertEqual(
            len([result for result in results if result is not None]),
            10,
        )

    def test_missing_redis_fails_closed(self):
        limiter = RedisFixedWindowLimiter(1, 60, "test")
        with patch(
            "app.core.rate_limit.get_redis",
            new=AsyncMock(return_value=None),
        ):
            with self.assertRaises(RateLimitBackendUnavailable):
                _run(limiter.retry_after("k"))

    def test_redis_error_fails_closed(self):
        limiter = RedisFixedWindowLimiter(1, 60, "test")
        with self.assertRaises(RateLimitBackendUnavailable):
            _run(limiter.retry_after("k", client=FakeRedis(fail=True)))


class RegistrationRateLimitTests(unittest.TestCase):
    def test_registration_returns_503_when_redis_is_down(self):
        request = SimpleNamespace(client=SimpleNamespace(host="1.2.3.4"))
        with patch(
            "app.core.rate_limit.get_redis",
            new=AsyncMock(return_value=None),
        ):
            with self.assertRaises(HTTPException) as ctx:
                _run(
                    registration_router._enforce_rate_limits(
                        request, "65010001"
                    )
                )

        self.assertEqual(ctx.exception.status_code, 503)
        self.assertIn("ระบบไม่พร้อมใช้งาน", ctx.exception.detail)


class AuthRateLimitTests(unittest.TestCase):
    def setUp(self):
        self.app = FastAPI()
        self.app.include_router(auth_router.router)

        def override_get_db():
            yield MagicMock()

        self.app.dependency_overrides[get_db] = override_get_db
        self.client = TestClient(self.app)
        self.addCleanup(self.app.dependency_overrides.pop, get_db, None)

    def _post(self, path, payload):
        return self.client.post(path, json=payload)

    def test_request_otp_email_limit_returns_429(self):
        fake = FakeRedis()
        with (
            patch(
                "app.core.rate_limit.get_redis",
                new=AsyncMock(return_value=fake),
            ),
            patch.object(auth_router, "_lookup_role", return_value=None),
        ):
            for _ in range(3):
                response = self._post(
                    "/auth/request-otp",
                    {"email": "student@example.com"},
                )
                self.assertEqual(response.status_code, 200, response.text)

            limited = self._post(
                "/auth/request-otp",
                {"email": "student@example.com"},
            )

        self.assertEqual(limited.status_code, 429, limited.text)
        self.assertEqual(
            limited.json()["detail"],
            "คำขอมากเกินไป กรุณาลองใหม่ภายหลัง",
        )
        self.assertIn("Retry-After", limited.headers)

    def test_request_otp_ip_limit_returns_429(self):
        fake = FakeRedis()
        with (
            patch(
                "app.core.rate_limit.get_redis",
                new=AsyncMock(return_value=fake),
            ),
            patch.object(
                auth_router,
                "_REQUEST_OTP_IP_LIMITER",
                RedisFixedWindowLimiter(2, 900, "test:req-ip"),
            ),
            patch.object(auth_router, "_lookup_role", return_value=None),
        ):
            for index in range(2):
                response = self._post(
                    "/auth/request-otp",
                    {"email": f"user{index}@example.com"},
                )
                self.assertEqual(response.status_code, 200, response.text)

            limited = self._post(
                "/auth/request-otp",
                {"email": "user2@example.com"},
            )

        self.assertEqual(limited.status_code, 429, limited.text)
        self.assertIn("Retry-After", limited.headers)

    def test_verify_otp_email_limit_returns_429(self):
        fake = FakeRedis()
        with (
            patch(
                "app.core.rate_limit.get_redis",
                new=AsyncMock(return_value=fake),
            ),
            patch.object(
                auth_router,
                "_VERIFY_OTP_EMAIL_LIMITER",
                RedisFixedWindowLimiter(2, 900, "test:verify-email"),
            ),
            patch.object(
                auth_router, "get_lock_ttl", new=AsyncMock(return_value=0)
            ),
            patch.object(
                auth_router,
                "_lookup_role",
                return_value=("student", "65010001"),
            ),
            patch.object(
                auth_router, "verify_otp", new=AsyncMock(return_value=False)
            ),
            patch.object(
                auth_router,
                "get_attempts_remaining",
                new=AsyncMock(return_value=4),
            ),
        ):
            for _ in range(2):
                response = self._post(
                    "/auth/verify-otp",
                    {"email": "student@example.com", "otp": "000000"},
                )
                self.assertEqual(response.status_code, 400, response.text)

            limited = self._post(
                "/auth/verify-otp",
                {"email": "student@example.com", "otp": "000000"},
            )

        self.assertEqual(limited.status_code, 429, limited.text)
        self.assertEqual(
            limited.json()["detail"],
            "คำขอมากเกินไป กรุณาลองใหม่ภายหลัง",
        )
        self.assertIn("Retry-After", limited.headers)

    def test_verify_otp_email_limit_is_per_client_ip(self):
        """S3: one IP burning the email limiter must not block another IP."""
        fake = FakeRedis()
        attacker = TestClient(self.app, client=("203.0.113.9", 5000))
        owner = TestClient(self.app, client=("198.51.100.7", 5000))
        body = {"email": "student@example.com", "otp": "000000"}
        with (
            patch("app.core.rate_limit.get_redis", new=AsyncMock(return_value=fake)),
            patch.object(
                auth_router,
                "_VERIFY_OTP_EMAIL_LIMITER",
                RedisFixedWindowLimiter(2, 900, "test:verify-email-ip"),
            ),
            patch.object(auth_router, "get_lock_ttl", new=AsyncMock(return_value=0)) as lock,
            patch.object(auth_router, "_lookup_role", return_value=("student", "65010001")),
            patch.object(auth_router, "verify_otp", new=AsyncMock(return_value=False)) as verify,
            patch.object(auth_router, "get_attempts_remaining", new=AsyncMock(return_value=4)),
        ):
            for _ in range(2):
                self.assertEqual(attacker.post("/auth/verify-otp", json=body).status_code, 400)
            self.assertEqual(attacker.post("/auth/verify-otp", json=body).status_code, 429)
            self.assertEqual(owner.post("/auth/verify-otp", json=body).status_code, 400)

        lock.assert_any_await("student@example.com", "198.51.100.7")
        self.assertEqual(verify.await_args.kwargs["client_ip"], "198.51.100.7")

    def test_verify_otp_ip_limit_returns_429(self):
        fake = FakeRedis()
        with (
            patch(
                "app.core.rate_limit.get_redis",
                new=AsyncMock(return_value=fake),
            ),
            patch.object(
                auth_router,
                "_VERIFY_OTP_IP_LIMITER",
                RedisFixedWindowLimiter(2, 900, "test:verify-ip"),
            ),
            patch.object(
                auth_router, "get_lock_ttl", new=AsyncMock(return_value=0)
            ),
            patch.object(
                auth_router,
                "_lookup_role",
                return_value=("student", "65010001"),
            ),
            patch.object(
                auth_router, "verify_otp", new=AsyncMock(return_value=False)
            ),
            patch.object(
                auth_router,
                "get_attempts_remaining",
                new=AsyncMock(return_value=4),
            ),
        ):
            for index in range(2):
                response = self._post(
                    "/auth/verify-otp",
                    {
                        "email": f"user{index}@example.com",
                        "otp": "000000",
                    },
                )
                self.assertEqual(response.status_code, 400, response.text)

            limited = self._post(
                "/auth/verify-otp",
                {"email": "user2@example.com", "otp": "000000"},
            )

        self.assertEqual(limited.status_code, 429, limited.text)
        self.assertIn("Retry-After", limited.headers)

    def test_request_otp_returns_503_when_redis_is_down(self):
        with patch(
            "app.core.rate_limit.get_redis",
            new=AsyncMock(return_value=None),
        ):
            response = self._post(
                "/auth/request-otp",
                {"email": "student@example.com"},
            )

        self.assertEqual(response.status_code, 503, response.text)
        self.assertIn(
            "ระบบยืนยันตัวตนไม่พร้อมใช้งานชั่วคราว",
            response.json()["detail"],
        )

    def test_verify_otp_returns_503_when_redis_is_down(self):
        with patch(
            "app.core.rate_limit.get_redis",
            new=AsyncMock(return_value=None),
        ):
            response = self._post(
                "/auth/verify-otp",
                {"email": "student@example.com", "otp": "000000"},
            )

        self.assertEqual(response.status_code, 503, response.text)
        self.assertIn(
            "ระบบยืนยันตัวตนไม่พร้อมใช้งานชั่วคราว",
            response.json()["detail"],
        )


class OtpServiceRedisTests(unittest.TestCase):
    def test_create_otp_raises_when_redis_is_missing(self):
        with patch.object(
            otp_service, "get_redis", new=AsyncMock(return_value=None)
        ):
            with self.assertRaises(RedisUnavailableError):
                _run(
                    otp_service.create_otp(
                        "student@example.com", "student", db=None
                    )
                )

    def test_verify_otp_wraps_redis_connection_error(self):
        with patch.object(
            otp_service,
            "get_redis",
            new=AsyncMock(return_value=FakeRedis(fail=True)),
        ):
            with self.assertRaises(RedisUnavailableError):
                _run(
                    otp_service.verify_otp(
                        "student@example.com", "student", "123456"
                    )
                )


class HealthCheckTests(unittest.TestCase):
    def test_health_reports_redis_ok(self):
        from app.main import health_check

        with patch("app.core.redis.redis_client", FakeRedis()):
            body = _run(health_check())

        self.assertEqual(body["status"], "running")
        self.assertEqual(body["redis"], "ok")

    def test_health_reports_redis_down(self):
        from app.main import health_check

        with patch("app.core.redis.redis_client", FakeRedis(fail=True)):
            body = _run(health_check())

        self.assertEqual(body["status"], "running")
        self.assertEqual(body["redis"], "down")


if __name__ == "__main__":
    unittest.main()
