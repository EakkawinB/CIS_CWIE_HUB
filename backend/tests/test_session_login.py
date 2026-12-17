"""Module 2b in use: OTP/SSO login, logout, Admin force logout (CLAUDE.md R13, R17, R23)."""

import unittest

from tests.session_helpers import *  # noqa: F401,F403
from tests.session_helpers import Base2b, run  # noqa: F401


class LoginLogoutTests(Base2b):
    def setUp(self):
        super().setUp()
        for target in ("app.core.rate_limit.get_redis", "app.services.otp_service.get_redis"):
            p = patch(target, new=AsyncMock(return_value=self.redis))
            p.start()
            self.addCleanup(p.stop)

    def _login(self):
        with (
            patch.object(auth_router, "_lookup_role", return_value=("student", str(USER_ID))),
            patch.object(auth_router, "verify_otp", new=AsyncMock(return_value=True)),
        ):
            return self.client.post(
                "/auth/verify-otp",
                json={"email": "s1@email.kmutnb.ac.th", "otp": "123456"},
                headers={"User-Agent": "unit-test"},
            )

    def test_verify_otp_sets_cookies_and_records_the_session(self):
        res = self._login()
        self.assertEqual(res.status_code, 200, res.text)
        cookies = " ".join(res.headers.get_list("set-cookie"))
        self.assertIn(settings.SESSION_COOKIE_NAME + "=", cookies)
        self.assertIn(settings.CSRF_COOKIE_NAME + "=", cookies)
        body = res.json()
        self.assertEqual(body["role"], "student")
        self.assertIn("access_token", body)  # kept until the frontend moves to cookies (2g)
        claims = jwt.decode(body["access_token"], settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        row = self.row(claims["jti"])
        self.assertEqual(row.login_method, "otp")
        self.assertEqual(row.user_id, USER_ID)
        self.assertEqual(row.user_agent, "unit-test")

    def test_verify_otp_answers_503_when_redis_cannot_hold_the_session(self):
        class OnlyLoginFails(FakeRedis):
            async def setex(self, *a, **k):
                from redis.exceptions import ConnectionError
                raise ConnectionError("down")

        redis = OnlyLoginFails(clock=self.clock)
        with patch.object(session_service, "get_redis", new=AsyncMock(return_value=redis)):
            res = self._login()
        self.assertEqual(res.status_code, 503, res.text)
        self.assertNotIn("set-cookie", {k.lower() for k in res.headers})

    def test_logout_revokes_the_session_and_clears_cookies(self):
        issued = self.issue()
        headers = {**self.cookie(issued.token), "X-CSRF-Token": issued.csrf_token}
        res = self.client.post("/auth/logout", headers=headers)
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(" ".join(res.headers.get_list("set-cookie")).lower().count("max-age=0"), 2)
        self.assertIsNotNone(self.row(issued.jti).revoked_at)
        self.assertEqual(self.client.get("/probe", headers=self.cookie(issued.token)).status_code, 401)

    def test_logout_through_a_cookie_needs_the_csrf_header(self):
        issued = self.issue()
        res = self.client.post("/auth/logout", headers=self.cookie(issued.token))
        self.assertEqual(res.status_code, 403)
        self.assertEqual(self.client.get("/probe", headers=self.cookie(issued.token)).status_code, 200)

    def test_logout_with_a_legacy_token_just_clears_cookies(self):
        token = create_access_token(profile_id=str(USER_ID), email="s1@email.kmutnb.ac.th", role="student")
        res = self.client.post("/auth/logout", headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(res.status_code, 200, res.text)


class SsoCallbackTests(Base2b):
    def setUp(self):
        super().setUp()
        self.app.include_router(sso_router.router)
        self.client = TestClient(self.app, follow_redirects=False)

    def _callback(self):
        with (
            patch.object(sso_router, "_consume_state", new=AsyncMock(return_value={
                "verifier": "v", "nonce": "n", "browser": sso_router._digest("this-browser")})),
            patch.object(sso_service, "verify_id_token", return_value={"sub": "x"}),
            patch.object(sso_service, "missing_configuration", return_value=[]),
            patch.object(sso_service, "exchange_code_for_token", return_value={"access_token": "sso", "id_token": "tok"}),
            patch.object(sso_service, "fetch_user_info", return_value={"email": "s1@email.kmutnb.ac.th"}),
            patch.object(sso_service, "candidate_emails", return_value=["s1@email.kmutnb.ac.th"]),
            patch.object(sso_router, "_lookup_role", return_value=("student", str(USER_ID))),
        ):
            return self.client.get(
                "/auth/sso/callback",
                params={"code": "c", "state": "s"},
                headers={"User-Agent": "sso-test", "Cookie": f"{sso_router.STATE_COOKIE_NAME}=this-browser"},
            )

    def test_callback_starts_a_session_and_sets_the_cookies(self):
        res = self._callback()
        self.assertEqual(res.status_code, 302, res.text)
        cookies = " ".join(res.headers.get_list("set-cookie"))
        self.assertIn(settings.SESSION_COOKIE_NAME + "=", cookies)
        self.assertIn(settings.CSRF_COOKIE_NAME + "=", cookies)
        fragment = res.headers["location"].split("#", 1)[1]
        from urllib.parse import parse_qs
        token = parse_qs(fragment)["access_token"][0]
        claims = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        row = self.row(claims["jti"])
        self.assertEqual(row.login_method, "sso")
        self.assertEqual(row.user_id, USER_ID)

    def test_callback_with_redis_down_redirects_with_an_error_and_no_cookie(self):
        self.redis.fail = True
        res = self._callback()
        self.assertEqual(res.status_code, 302)
        self.assertIn("error=", res.headers["location"])
        cookies = " ".join(res.headers.get_list("set-cookie"))
        self.assertNotIn(settings.SESSION_COOKIE_NAME + "=", cookies)
        self.assertNotIn(settings.CSRF_COOKIE_NAME + "=", cookies)


class ForceLogoutTests(Base2b):
    def _admin(self):
        token = create_access_token(profile_id=str(ADMIN_ID), email="admin@email.kmutnb.ac.th", role="admin")
        return {"Authorization": f"Bearer {token}"}

    def test_admin_force_logout_revokes_every_session_and_writes_an_audit_row(self):
        first, second = self.issue(), self.issue()
        res = self.client.post(f"/admin/users/{USER_ID}/force-logout", headers=self._admin())
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["revoked"], 2)
        for issued in (first, second):
            self.assertEqual(self.client.get("/probe", headers=self.cookie(issued.token)).status_code, 401)
        db = self.Session()
        entry = db.query(AuditLog).filter(AuditLog.action_code == "admin.user.force_logout").one()
        db.close()
        self.assertEqual(entry.target_id, str(USER_ID))
        self.assertEqual(entry.details["revoked"], 2)

    def test_unknown_user_is_404(self):
        res = self.client.post(f"/admin/users/{uuid4()}/force-logout", headers=self._admin())
        self.assertEqual(res.status_code, 404)

    def test_only_admin_may_force_logout(self):
        issued = self.issue()
        res = self.client.post(
            f"/admin/users/{OTHER_ID}/force-logout",
            headers={"Authorization": f"Bearer {issued.token}"},
        )
        self.assertEqual(res.status_code, 403)


if __name__ == "__main__":
    unittest.main()
