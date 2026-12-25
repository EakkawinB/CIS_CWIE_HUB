"""Offline tests for the OTP security hardening.

Covers uniform responses, lockout, atomic single-use verification, audit
hashing/retention, the SECRET_KEY guard and the docs toggle. No real Redis,
database, SMTP or Resend call is made.
"""

import asyncio
import os
import subprocess
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import Settings
from app.database import get_db
from app.models.otp import OTPCode
from app.routers import auth as auth_router
from app.services import otp_service
from app.services.email_service import EmailService
from tests.fake_redis import FakeRedis


BACKEND_DIR = Path(__file__).resolve().parent.parent


def _run(coro):
    return asyncio.run(coro)


class FakeEmailService:
    def __init__(self):
        self.otp_messages = []
        self.lockout_messages = []

    async def send_otp_email(self, email, otp, role):
        self.otp_messages.append((email, otp, role))
        return True

    async def send_lockout_email(self, email, role):
        self.lockout_messages.append((email, role))
        return True


class OtpAuditTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        OTPCode.__table__.create(self.engine)
        self.SessionLocal = sessionmaker(
            bind=self.engine, autoflush=False, autocommit=False
        )
        self.db = self.SessionLocal()
        self.addCleanup(self.engine.dispose)
        self.addCleanup(self.db.close)

        self.fake_redis = FakeRedis()
        self.email = FakeEmailService()
        self.redis_patch = patch.object(
            otp_service,
            "get_redis",
            new=AsyncMock(return_value=self.fake_redis),
        )
        self.email_patch = patch.object(
            otp_service, "get_email_service", return_value=self.email
        )
        self.redis_patch.start()
        self.email_patch.start()
        self.addCleanup(self.redis_patch.stop)
        self.addCleanup(self.email_patch.stop)

    def test_audit_stores_hmac_not_plaintext(self):
        otp = _run(
            otp_service.create_otp("a@example.com", "student", self.db)
        )

        row = self.db.query(OTPCode).one()
        self.assertEqual(len(otp), 6)
        self.assertNotEqual(row.otp_hash, otp)
        self.assertEqual(row.otp_hash, otp_service.hash_otp(otp))
        self.assertEqual(len(row.otp_hash), 64)

    def test_old_audit_rows_are_deleted(self):
        now = datetime.now(timezone.utc)
        old = OTPCode(
            email="old@example.com",
            role="student",
            otp=otp_service.hash_otp("111111"),
            expired_at=now - timedelta(days=31),
            created_at=now - timedelta(days=31),
        )
        recent = OTPCode(
            email="recent@example.com",
            role="student",
            otp=otp_service.hash_otp("222222"),
            expired_at=now - timedelta(days=1),
            created_at=now - timedelta(days=1),
        )
        self.db.add_all([old, recent])
        self.db.commit()

        _run(otp_service.create_otp("new@example.com", "student", self.db))

        emails = {row.email for row in self.db.query(OTPCode).all()}
        self.assertNotIn("old@example.com", emails)
        self.assertIn("recent@example.com", emails)
        self.assertIn("new@example.com", emails)

    def test_new_otp_does_not_reset_failure_counter(self):
        _run(otp_service.record_failed_attempt("a@example.com"))
        self.assertIn("otp:fail:a@example.com", self.fake_redis.data)

        _run(otp_service.create_otp("a@example.com", "student", self.db))

        # Issuing a new OTP must not clear the counter: doing so would let an
        # attacker compare 400 vs 429 and learn whether the email exists.
        self.assertIn("otp:fail:a@example.com", self.fake_redis.data)

    def test_successful_verify_resets_failure_counter(self):
        _run(
            self.fake_redis.setex(
                "otp:student:a@example.com", 180, otp_service.hash_otp("123456")
            )
        )
        _run(otp_service.record_failed_attempt("a@example.com"))
        _run(otp_service.record_failed_attempt("a@example.com"))

        self.assertTrue(
            _run(
                otp_service.verify_otp(
                    "a@example.com", "student", "123456"
                )
            )
        )
        self.assertNotIn("otp:fail:a@example.com", self.fake_redis.data)


class OtpLockoutTests(unittest.TestCase):
    def setUp(self):
        self.fake_redis = FakeRedis()
        self.email = FakeEmailService()
        self.redis_patch = patch.object(
            otp_service,
            "get_redis",
            new=AsyncMock(return_value=self.fake_redis),
        )
        self.email_patch = patch.object(
            otp_service, "get_email_service", return_value=self.email
        )
        self.redis_patch.start()
        self.email_patch.start()
        self.addCleanup(self.redis_patch.stop)
        self.addCleanup(self.email_patch.stop)

    def test_five_wrong_attempts_lock_and_send_one_email(self):
        for _ in range(4):
            self.assertFalse(
                _run(
                    otp_service.verify_otp(
                        "a@example.com", "student", "000000"
                    )
                )
            )

        with self.assertRaises(otp_service.OTPLockedError) as ctx:
            _run(
                otp_service.verify_otp(
                    "a@example.com", "student", "000000"
                )
            )

        self.assertEqual(ctx.exception.retry_after, otp_service.OTP_LOCK_TTL)
        self.assertEqual(len(self.email.lockout_messages), 1)

        # A sixth attempt is locked immediately and sends no second email.
        with self.assertRaises(otp_service.OTPLockedError):
            _run(
                otp_service.verify_otp(
                    "a@example.com", "student", "000000"
                )
            )
        self.assertEqual(len(self.email.lockout_messages), 1)

    def test_admin_clear_lockout_unlocks_account(self):
        """S3: reset-otp must lift an active lock, not only revoke the code."""
        for _ in range(5):
            try:
                _run(otp_service.verify_otp("a@example.com", "student", "000000"))
            except otp_service.OTPLockedError:
                pass
        self.assertGreater(_run(otp_service.get_lock_ttl("a@example.com")), 0)

        _run(otp_service.clear_lockout("a@example.com"))

        self.assertEqual(_run(otp_service.get_lock_ttl("a@example.com")), 0)
        self.assertNotIn("otp:fail:a@example.com", self.fake_redis.data)
        self.assertNotIn("otp:lock-notified:a@example.com", self.fake_redis.data)

    def test_lockout_email_marker_prevents_duplicate(self):
        _run(
            otp_service._send_lockout_notice_once(
                self.fake_redis, "a@example.com", "student"
            )
        )
        _run(
            otp_service._send_lockout_notice_once(
                self.fake_redis, "a@example.com", "student"
            )
        )

        self.assertEqual(len(self.email.lockout_messages), 1)
        self.assertIn(
            "otp:lock-notified:a@example.com", self.fake_redis.data
        )

    def test_concurrent_failures_lock_once(self):
        async def _run_all():
            return await asyncio.gather(
                *[
                    otp_service.verify_otp(
                        "a@example.com", "student", "000000"
                    )
                    for _ in range(5)
                ],
                return_exceptions=True,
            )

        results = _run(_run_all())
        locked = [
            result
            for result in results
            if isinstance(result, otp_service.OTPLockedError)
        ]

        self.assertEqual(len(locked), 1)
        self.assertEqual(results.count(False), 4)
        self.assertEqual(len(self.email.lockout_messages), 1)

    def test_unknown_email_failures_lock_too(self):
        for _ in range(4):
            self.assertEqual(
                _run(
                    otp_service.record_failed_attempt("ghost@example.com")
                ),
                0,
            )

        self.assertEqual(
            _run(otp_service.record_failed_attempt("ghost@example.com")),
            otp_service.OTP_LOCK_TTL,
        )

    def test_atomic_verify_is_single_use_under_concurrency(self):
        _run(
            self.fake_redis.setex(
                "otp:student:a@example.com", 180, otp_service.hash_otp("123456")
            )
        )

        async def _concurrent_verify():
            return await asyncio.gather(
                *[
                    otp_service.verify_otp(
                        "a@example.com", "student", "123456"
                    )
                    for _ in range(5)
                ]
            )

        results = _run(_concurrent_verify())

        self.assertEqual(results.count(True), 1)
        self.assertEqual(results.count(False), 4)

    def test_wrong_code_does_not_consume_the_otp(self):
        _run(
            self.fake_redis.setex(
                "otp:student:a@example.com", 180, otp_service.hash_otp("123456")
            )
        )

        self.assertFalse(
            _run(
                otp_service.verify_otp(
                    "a@example.com", "student", "000000"
                )
            )
        )
        self.assertTrue(
            _run(
                otp_service.verify_otp(
                    "a@example.com", "student", "123456"
                )
            )
        )


class AuthEnumerationTests(unittest.TestCase):
    def setUp(self):
        self.app = FastAPI()
        self.app.include_router(auth_router.router)

        def override_get_db():
            yield MagicMock()

        self.app.dependency_overrides[get_db] = override_get_db
        self.client = TestClient(self.app)
        self.addCleanup(self.app.dependency_overrides.pop, get_db, None)
        self.fake_redis = FakeRedis()

    def _post(self, path, payload):
        return self.client.post(path, json=payload)

    def _redis_patch(self):
        return patch(
            "app.core.rate_limit.get_redis",
            new=AsyncMock(return_value=self.fake_redis),
        )

    def test_request_otp_unknown_email_is_uniform_200(self):
        create_mock = AsyncMock()
        with (
            self._redis_patch(),
            patch.object(auth_router, "_lookup_role", return_value=None),
            patch.object(auth_router, "create_otp", new=create_mock),
        ):
            response = self._post(
                "/auth/request-otp", {"email": "ghost@example.com"}
            )

        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(
            response.json(),
            {
                "success": True,
                "message": auth_router._REQUEST_OTP_MESSAGE,
                "email": "ghost@example.com",
                "requests_remaining": 2,
                "request_warning": False,
            },
        )
        self.assertNotIn("role", response.json())
        create_mock.assert_not_awaited()

    def test_request_otp_known_email_has_same_shape(self):
        create_mock = AsyncMock(return_value="123456")
        with (
            self._redis_patch(),
            patch.object(
                auth_router,
                "_lookup_role",
                return_value=("student", "65010001"),
            ),
            patch.object(auth_router, "create_otp", new=create_mock),
        ):
            response = self._post(
                "/auth/request-otp", {"email": "student@example.com"}
            )

        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(
            response.json(),
            {
                "success": True,
                "message": auth_router._REQUEST_OTP_MESSAGE,
                "email": "student@example.com",
                "requests_remaining": 2,
                "request_warning": False,
            },
        )
        create_mock.assert_awaited_once()

    def test_verify_otp_unknown_email_is_uniform_400(self):
        with (
            self._redis_patch(),
            patch.object(
                auth_router, "get_lock_ttl", new=AsyncMock(return_value=0)
            ),
            patch.object(auth_router, "_lookup_role", return_value=None),
            patch.object(
                auth_router,
                "record_failed_attempt",
                new=AsyncMock(return_value=0),
            ),
            patch.object(
                auth_router,
                "get_attempts_remaining",
                new=AsyncMock(return_value=4),
            ),
        ):
            response = self._post(
                "/auth/verify-otp",
                {"email": "ghost@example.com", "otp": "000000"},
            )

        self.assertEqual(response.status_code, 400, response.text)
        self.assertEqual(
            response.json()["detail"], auth_router._OTP_INVALID_MESSAGE
        )
        self.assertEqual(response.json()["attempts_remaining"], 4)
        self.assertFalse(response.json()["attempts_warning"])

    def test_verify_otp_lockout_returns_429(self):
        with (
            self._redis_patch(),
            patch.object(
                auth_router, "get_lock_ttl", new=AsyncMock(return_value=900)
            ),
        ):
            response = self._post(
                "/auth/verify-otp",
                {"email": "student@example.com", "otp": "000000"},
            )

        self.assertEqual(response.status_code, 429, response.text)
        self.assertEqual(
            response.json()["detail"], auth_router._OTP_LOCKED_MESSAGE
        )
        self.assertEqual(response.headers.get("Retry-After"), "900")

    def test_verify_otp_locked_error_from_service_returns_429(self):
        with (
            self._redis_patch(),
            patch.object(
                auth_router, "get_lock_ttl", new=AsyncMock(return_value=0)
            ),
            patch.object(
                auth_router,
                "_lookup_role",
                return_value=("student", "65010001"),
            ),
            patch.object(
                auth_router,
                "verify_otp",
                new=AsyncMock(
                    side_effect=otp_service.OTPLockedError(900)
                ),
            ),
        ):
            response = self._post(
                "/auth/verify-otp",
                {"email": "student@example.com", "otp": "000000"},
            )

        self.assertEqual(response.status_code, 429, response.text)
        self.assertEqual(
            response.json()["detail"], auth_router._OTP_LOCKED_MESSAGE
        )
        self.assertEqual(response.headers.get("Retry-After"), "900")

    def test_request_otp_rejects_email_over_254(self):
        response = self._post(
            "/auth/request-otp",
            {"email": "a" * 250 + "@example.com"},
        )
        self.assertEqual(response.status_code, 422, response.text)

    def test_verify_otp_requires_six_digits(self):
        response = self._post(
            "/auth/verify-otp",
            {"email": "student@example.com", "otp": "12345"},
        )
        self.assertEqual(response.status_code, 422, response.text)

    def test_verify_otp_rejects_unicode_digits(self):
        response = self._post(
            "/auth/verify-otp",
            {"email": "student@example.com", "otp": "١٢٣٤٥٦"},
        )
        self.assertEqual(response.status_code, 422, response.text)

    def test_verify_otp_wrong_code_returns_uniform_400(self):
        with (
            self._redis_patch(),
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
                new=AsyncMock(return_value=2),
            ),
        ):
            response = self._post(
                "/auth/verify-otp",
                {"email": "student@example.com", "otp": "000000"},
            )

        self.assertEqual(response.status_code, 400, response.text)
        self.assertEqual(
            response.json()["detail"], auth_router._OTP_INVALID_MESSAGE
        )
        self.assertEqual(response.json()["attempts_remaining"], 2)
        self.assertTrue(response.json()["attempts_warning"])


class OtpLimitConfigTests(unittest.TestCase):
    def test_ip_limits_are_campus_nat_friendly(self):
        self.assertEqual(
            auth_router._REQUEST_OTP_IP_LIMITER.limit, 300
        )
        self.assertEqual(
            auth_router._VERIFY_OTP_IP_LIMITER.limit, 150
        )


class SecretKeyGuardTests(unittest.TestCase):
    def _settings(self, key):
        return Settings(
            SECRET_KEY=key,
            APP_NAME="test",
            APP_VERSION="1",
            DATABASE_URL="sqlite://",
        )

    def test_short_key_is_rejected(self):
        with self.assertRaises(ValidationError):
            self._settings("short")

    def test_placeholder_key_is_rejected(self):
        with self.assertRaises(ValidationError):
            self._settings(
                "change-me-to-a-random-secret-key-0123456789"
            )

    def test_valid_key_is_accepted(self):
        key = "0123456789abcdef0123456789abcdef"
        self.assertEqual(self._settings(key).SECRET_KEY, key)


class DocsToggleTests(unittest.TestCase):
    def test_default_docs_are_enabled(self):
        # Assert the code-level default, not the loaded instance: a developer's
        # .env may legitimately set DOCS_ENABLED=false for local testing.
        self.assertTrue(Settings.model_fields["DOCS_ENABLED"].default)

    def test_docs_disabled_via_env(self):
        env = os.environ.copy()
        env["DOCS_ENABLED"] = "false"
        env["SECRET_KEY"] = "0123456789abcdef0123456789abcdef"

        result = subprocess.run(
            [
                sys.executable,
                "-c",
                (
                    "from app.main import app; "
                    "print(app.docs_url, app.redoc_url, app.openapi_url)"
                ),
            ],
            cwd=str(BACKEND_DIR),
            env=env,
            capture_output=True,
            text=True,
            timeout=60,
        )

        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), "None None None")


class LockoutEmailTemplateTests(unittest.TestCase):
    def test_template_is_ltr_and_has_no_otp(self):
        service = EmailService()
        subject, html_body, text_body = service._create_lockout_email(
            "student@example.com", "student"
        )

        self.assertIn("ล็อก", subject)
        self.assertIn("10 นาที", text_body)
        self.assertIn('dir="ltr"', html_body)
        self.assertIn("student@example.com", html_body)
        self.assertNotIn("รหัส OTP ของคุณ", html_body)

    def test_template_escapes_recipient_email(self):
        service = EmailService()
        _, html_body, _ = service._create_lockout_email(
            "<script>alert(1)</script>@example.com", "student"
        )

        self.assertNotIn("<script>", html_body)
        self.assertIn("&lt;script&gt;", html_body)


if __name__ == "__main__":
    unittest.main()
