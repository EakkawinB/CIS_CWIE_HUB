"""Module 2d: allowed e-mail domains from config, the switch that turns e-mail
OTP off for university roles, and the APP_ENV guard on the dev login flag
(CLAUDE.md R11, R12 Admin, R23 points 8-9).

Offline: in-memory SQLite and a fake Redis.
"""

import unittest

from pydantic import ValidationError

from app.config import Settings
from app.core import email_domains
from tests.session_helpers import *  # noqa: F401,F403
from tests.session_helpers import Base2b, run  # noqa: F401


class DomainRuleTests(unittest.TestCase):
    def test_the_three_university_domains_are_allowed_by_default(self):
        for address in (
            "a@email.kmutnb.ac.th",
            "a@kmutnb.ac.th",
            "a@sci.kmutnb.ac.th",
            "A@Email.KMUTNB.ac.th",
            "  a@kmutnb.ac.th ",
        ):
            self.assertTrue(email_domains.is_allowed(address), address)

    def test_other_domains_and_lookalikes_are_not(self):
        for address in (
            "a@example.com",
            "a@gmail.com",
            "a@kmutnb.ac.th.evil.com",
            "a@evilkmutnb.ac.th",
            "a@mail.kmutnb.ac.th",
            "kmutnb.ac.th",
            "",
            None,
            "a@",
        ):
            self.assertFalse(email_domains.is_allowed(address), address)

    def test_the_list_comes_from_config(self):
        with patch.object(settings, "ALLOWED_EMAIL_DOMAINS", "example.com, uni.ac.th"):
            self.assertTrue(email_domains.is_allowed("a@example.com"))
            self.assertTrue(email_domains.is_allowed("a@UNI.ac.th"))
            self.assertFalse(email_domains.is_allowed("a@kmutnb.ac.th"))


class SettingsGuardTests(unittest.TestCase):
    base = dict(
        APP_NAME="t",
        APP_VERSION="t",
        DATABASE_URL="postgresql://u:p@localhost/db",
        SECRET_KEY="0123456789abcdef0123456789abcdef",
    )

    def make(self, **extra):
        return Settings(_env_file=None, **{**self.base, **extra})

    def test_dev_login_is_off_by_default(self):
        self.assertFalse(self.make().DEV_LOGIN_ENABLED)

    def test_dev_login_may_be_on_only_when_the_environment_is_local(self):
        self.assertTrue(self.make(APP_ENV="local", DEV_LOGIN_ENABLED=True).DEV_LOGIN_ENABLED)
        for env in ("production", "staging", "", "LOCAL "):
            with self.subTest(env=env), self.assertRaises(ValidationError):
                self.make(APP_ENV=env, DEV_LOGIN_ENABLED=True)

    def test_default_environment_is_not_local(self):
        self.assertNotEqual(self.make().APP_ENV, "local")


class OtpPolicyBase(Base2b):
    def setUp(self):
        super().setUp()
        db = self.Session()
        db.add_all(
            [
                User(user_id=uuid4(), email="staff.ok@email.kmutnb.ac.th", role="staff",
                     is_active=True, status="active"),
                User(user_id=uuid4(), email="staff.bad@example.com", role="staff",
                     is_active=True, status="active"),
                User(user_id=uuid4(), email="mentor@example.com", role="mentor",
                     is_active=True, status="active"),
            ]
        )
        db.commit()
        db.close()
        for target in ("app.core.rate_limit.get_redis", "app.services.otp_service.get_redis"):
            p = patch(target, new=AsyncMock(return_value=self.redis))
            p.start()
            self.addCleanup(p.stop)
        self.create = AsyncMock(return_value="123456")
        p = patch.object(auth_router, "create_otp", new=self.create)
        p.start()
        self.addCleanup(p.stop)
        p = patch.object(auth_router, "_profile_for_role", side_effect=lambda db, role, user: SimpleNamespace(
            staff_id="staff-1", mentor_id="mentor-1", advisor_id="adv-1", id=1, student_id="6500000001"))
        p.start()
        self.addCleanup(p.stop)

    def request_otp(self, email):
        return self.client.post("/auth/request-otp", json={"email": email})

    def verify(self, email, otp="000000"):
        return self.client.post("/auth/verify-otp", json={"email": email, "otp": otp})


from types import SimpleNamespace  # noqa: E402


class OtpDomainTests(OtpPolicyBase):
    def test_a_university_account_gets_a_code(self):
        self.assertEqual(self.request_otp("staff.ok@email.kmutnb.ac.th").status_code, 200)
        self.create.assert_awaited_once()

    def test_a_university_role_on_another_domain_gets_no_code(self):
        res = self.request_otp("staff.bad@example.com")
        self.assertEqual(res.status_code, 200, res.text)
        self.create.assert_not_awaited()

    def test_a_mentor_may_use_any_domain(self):
        self.assertEqual(self.request_otp("mentor@example.com").status_code, 200)
        self.create.assert_awaited_once()

    def test_the_answer_has_the_same_shape_for_every_address(self):
        shapes = {
            email: set(self.request_otp(email).json())
            for email in ("staff.ok@email.kmutnb.ac.th", "staff.bad@example.com", "ghost@nowhere.org")
        }
        self.assertEqual(len({frozenset(v) for v in shapes.values()}), 1, shapes)

    def test_verify_treats_a_disallowed_domain_like_an_unknown_email(self):
        bad = self.verify("staff.bad@example.com")
        ghost = self.verify("ghost@nowhere.org")
        self.assertEqual(bad.status_code, 400, bad.text)
        self.assertEqual(set(bad.json()), set(ghost.json()))
        self.assertEqual(bad.json()["attempts_remaining"], ghost.json()["attempts_remaining"])


class OtpInternalSwitchTests(OtpPolicyBase):
    def test_turning_it_off_stops_codes_for_university_roles_only(self):
        with patch.object(settings, "OTP_INTERNAL_ENABLED", False):
            staff = self.request_otp("staff.ok@email.kmutnb.ac.th")
            self.assertEqual(staff.status_code, 200)
            self.create.assert_not_awaited()
            mentor = self.request_otp("mentor@example.com")
            self.assertEqual(mentor.status_code, 200)
            self.create.assert_awaited_once()

    def test_verify_is_refused_for_university_roles_when_it_is_off(self):
        with patch.object(settings, "OTP_INTERNAL_ENABLED", False):
            res = self.verify("staff.ok@email.kmutnb.ac.th")
        self.assertEqual(res.status_code, 400, res.text)

    def test_it_is_on_by_default(self):
        self.assertTrue(settings.OTP_INTERNAL_ENABLED)

    def test_the_public_policy_tells_the_login_page(self):
        from app.routers import public as public_router
        self.app.include_router(public_router.router)
        for flag in (True, False):
            with patch.object(settings, "OTP_INTERNAL_ENABLED", flag):
                body = self.client.get("/public/otp-policy").json()
            self.assertEqual(body["internal_otp_enabled"], flag)


if __name__ == "__main__":
    unittest.main()
