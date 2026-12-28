"""Module 2b core: sessions, cookies, CSRF, revoke (CLAUDE.md R13, R17, R23)."""

import unittest

from tests.session_helpers import *  # noqa: F401,F403
from tests.session_helpers import Base2b, run  # noqa: F401


class SessionServiceTests(Base2b):
    def test_defaults_match_r13(self):
        self.assertEqual(settings.SESSION_IDLE_SECONDS, 1800)
        self.assertEqual(settings.SESSION_ABSOLUTE_SECONDS, 28800)
        self.assertTrue(settings.COOKIE_SECURE)
        self.assertEqual(settings.COOKIE_SAMESITE, "lax")

    def test_old_tokens_without_a_jti_are_refused_by_default(self):
        # Nothing issues them any more; conftest turns the flag on only so
        # the older tests that mint such tokens keep working.
        from app.config import Settings
        self.assertFalse(Settings.model_fields["AUTH_LEGACY_TOKENS_ENABLED"].default)

    def test_issue_session_records_the_login(self):
        issued = self.issue(method="sso")
        row = self.row(issued.jti)
        self.assertEqual(row.user_id, USER_ID)
        self.assertEqual(row.login_method, "sso")
        self.assertEqual(row.active_role, "student")
        self.assertEqual(row.ip, "203.0.113.7")
        self.assertEqual(row.user_agent, "pytest")
        self.assertIsNone(row.revoked_at)

    def test_token_carries_the_session_claims(self):
        issued = self.issue()
        claims = jwt.decode(issued.token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        self.assertEqual(claims["jti"], issued.jti)
        self.assertEqual(claims["role"], "student")
        self.assertEqual(claims["email"], "s1@email.kmutnb.ac.th")
        self.assertEqual(claims["sub"], str(USER_ID))
        self.assertIn("sid", claims)

    def test_absolute_limit_is_eight_hours(self):
        before = datetime.now(timezone.utc)
        issued = self.issue()
        span = (issued.expires_at - before).total_seconds()
        self.assertAlmostEqual(span, settings.SESSION_ABSOLUTE_SECONDS, delta=5)
        claims = jwt.decode(issued.token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        self.assertEqual(int(claims["exp"]), int(issued.expires_at.timestamp()))

    def test_idle_window_is_set_and_slides(self):
        issued = self.issue()
        payload = {"jti": issued.jti}
        key = session_service.idle_key(issued.jti)
        self.assertEqual(run(self.redis.ttl(key)), settings.SESSION_IDLE_SECONDS)
        self.clock.now += 1000
        run(session_service.check_session(payload))
        self.assertEqual(run(self.redis.ttl(key)), settings.SESSION_IDLE_SECONDS)

    def test_rejects_after_the_idle_timeout(self):
        issued = self.issue()
        self.clock.now += settings.SESSION_IDLE_SECONDS + 1
        with self.assertRaises(Exception) as ctx:
            run(session_service.check_session({"jti": issued.jti}))
        self.assertEqual(ctx.exception.status_code, 401)

    def test_unknown_session_is_rejected(self):
        with self.assertRaises(Exception) as ctx:
            run(session_service.check_session({"jti": "never-issued"}))
        self.assertEqual(ctx.exception.status_code, 401)

    def test_fails_closed_when_redis_is_down(self):
        issued = self.issue()
        self.redis.fail = True
        with self.assertRaises(Exception) as ctx:
            run(session_service.check_session({"jti": issued.jti}))
        self.assertEqual(ctx.exception.status_code, 503)

    def test_issue_fails_with_503_when_redis_is_down_and_leaves_no_row(self):
        self.redis.fail = True
        with self.assertRaises(Exception) as ctx:
            self.issue()
        self.assertEqual(ctx.exception.status_code, 503)
        db = self.Session()
        self.assertEqual(db.query(UserSession).count(), 0)
        db.close()

    def test_revoke_blocks_the_token_and_marks_the_row(self):
        issued = self.issue()
        db = self.Session()
        run(session_service.revoke_session(db, issued.jti))
        db.close()
        self.assertIsNotNone(self.row(issued.jti).revoked_at)
        with self.assertRaises(Exception) as ctx:
            run(session_service.check_session({"jti": issued.jti}))
        self.assertEqual(ctx.exception.status_code, 401)

    def test_revoke_user_sessions_revokes_only_that_users_live_sessions(self):
        first = self.issue()
        second = self.issue()
        done = self.issue()
        other = self.issue(user_id=OTHER_ID, email="s2@email.kmutnb.ac.th")
        db = self.Session()
        run(session_service.revoke_session(db, done.jti))
        count = run(session_service.revoke_user_sessions(db, USER_ID))
        db.close()
        self.assertEqual(count, 2)
        for issued in (first, second):
            with self.assertRaises(Exception):
                run(session_service.check_session({"jti": issued.jti}))
        run(session_service.check_session({"jti": other.jti}))

    def test_csrf_token_is_bound_to_the_session(self):
        a, b = self.issue(), self.issue()
        self.assertEqual(a.csrf_token, session_service.csrf_token_for(a.jti))
        self.assertNotEqual(a.csrf_token, b.csrf_token)

    def test_legacy_token_without_jti_follows_the_flag(self):
        run(session_service.check_session({"sub": "1"}))
        with patch.object(settings, "AUTH_LEGACY_TOKENS_ENABLED", False):
            with self.assertRaises(Exception) as ctx:
                run(session_service.check_session({"sub": "1"}))
        self.assertEqual(ctx.exception.status_code, 401)


class CookieTests(Base2b):
    def _cookies(self):
        response = Response()
        session_service.set_session_cookies(response, self.issue())
        return {
            c.split("=", 1)[0]: c for c in response.headers.getlist("set-cookie")
        }

    def test_session_cookie_is_httponly_secure_lax(self):
        header = self._cookies()[settings.SESSION_COOKIE_NAME].lower()
        self.assertIn("httponly", header)
        self.assertIn("secure", header)
        self.assertIn("samesite=lax", header)
        self.assertIn("path=/", header)

    def test_csrf_cookie_is_readable_by_the_page(self):
        header = self._cookies()[settings.CSRF_COOKIE_NAME].lower()
        self.assertNotIn("httponly", header)
        self.assertIn("secure", header)
        self.assertIn("samesite=lax", header)

    def test_clearing_expires_both_cookies(self):
        response = Response()
        session_service.clear_session_cookies(response)
        headers = " ".join(response.headers.getlist("set-cookie")).lower()
        self.assertIn(settings.SESSION_COOKIE_NAME.lower(), headers)
        self.assertIn(settings.CSRF_COOKIE_NAME.lower(), headers)
        self.assertEqual(headers.count("max-age=0"), 2)


class DependencyTests(Base2b):
    def test_cookie_session_can_read(self):
        issued = self.issue()
        res = self.client.get("/probe", headers=self.cookie(issued.token))
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["jti"], issued.jti)

    def test_no_credentials_is_401(self):
        self.assertEqual(self.client.get("/probe").status_code, 401)

    def test_cookie_write_without_csrf_header_is_403(self):
        issued = self.issue()
        res = self.client.post("/probe", headers=self.cookie(issued.token))
        self.assertEqual(res.status_code, 403, res.text)

    def test_cookie_write_with_wrong_csrf_header_is_403(self):
        issued = self.issue()
        other = self.issue()
        headers = {**self.cookie(issued.token), "X-CSRF-Token": other.csrf_token}
        self.assertEqual(self.client.post("/probe", headers=headers).status_code, 403)

    def test_cookie_write_with_the_right_csrf_header_is_ok(self):
        issued = self.issue()
        headers = {**self.cookie(issued.token), "X-CSRF-Token": issued.csrf_token}
        res = self.client.post("/probe", headers=headers)
        self.assertEqual(res.status_code, 200, res.text)

    def test_bearer_write_needs_no_csrf_header(self):
        issued = self.issue()
        res = self.client.post("/probe", headers={"Authorization": f"Bearer {issued.token}"})
        self.assertEqual(res.status_code, 200, res.text)

    def test_idle_expired_cookie_is_401(self):
        issued = self.issue()
        self.clock.now += settings.SESSION_IDLE_SECONDS + 5
        self.assertEqual(self.client.get("/probe", headers=self.cookie(issued.token)).status_code, 401)

    def test_expired_token_is_401(self):
        issued = self.issue()
        claims = jwt.decode(issued.token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        claims["exp"] = int(datetime.now(timezone.utc).timestamp()) - 10
        stale = jwt.encode(claims, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
        self.assertEqual(self.client.get("/probe", headers=self.cookie(stale)).status_code, 401)

    def test_redis_down_is_503(self):
        issued = self.issue()
        self.redis.fail = True
        self.assertEqual(self.client.get("/probe", headers=self.cookie(issued.token)).status_code, 503)

    def test_legacy_bearer_token_still_works_during_the_transition(self):
        token = create_access_token(profile_id=str(USER_ID), email="s1@email.kmutnb.ac.th", role="student")
        res = self.client.get("/probe", headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(res.status_code, 200, res.text)


class DisabledAccountTests(Base2b):
    real_account_check = True

    def test_disabled_account_loses_a_live_session(self):
        issued = self.issue()
        self.assertEqual(self.client.get("/probe", headers=self.cookie(issued.token)).status_code, 200)
        db = self.Session()
        db.query(User).filter(User.user_id == USER_ID).update({"is_active": False})
        db.commit()
        db.close()
        self.assertEqual(self.client.get("/probe", headers=self.cookie(issued.token)).status_code, 401)


if __name__ == "__main__":
    unittest.main()
