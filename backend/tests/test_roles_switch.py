"""Module 2c: user_roles, role switcher, /auth/me roles, login role choice
(CLAUDE.md R6, R12, R23)."""

import unittest

from tests.roles_helpers import *  # noqa: F401,F403
from tests.roles_helpers import RolesBase, MULTI_EMAIL, MULTI_ID  # noqa: F401
from tests.session_helpers import run  # noqa: F401


class RoleRuleTests(unittest.TestCase):
    def test_student_and_mentor_stand_alone(self):
        role_service.validate_role_set(["student"])
        role_service.validate_role_set(["mentor"])
        for combo in (["student", "staff"], ["mentor", "advisor"], ["student", "mentor"]):
            with self.assertRaises(ValueError, msg=combo):
                role_service.validate_role_set(combo)

    def test_advisor_staff_admin_combine_freely(self):
        role_service.validate_role_set(["advisor", "staff"])
        role_service.validate_role_set(["advisor", "staff", "admin"])

    def test_unknown_role_is_rejected(self):
        with self.assertRaises(ValueError):
            role_service.validate_role_set(["janitor"])

    def test_empty_set_is_rejected(self):
        with self.assertRaises(ValueError):
            role_service.validate_role_set([])


class RolesForUserTests(RolesBase):
    def test_roles_come_from_user_roles_in_catalogue_order(self):
        db = self.Session()
        user = db.get(User, MULTI_ID)
        self.assertEqual(role_service.roles_for_user(db, user), ["advisor", "staff"])
        db.close()

    def test_falls_back_to_users_role_when_there_are_no_rows(self):
        db = self.Session()
        db.query(UserRole).filter(UserRole.user_id == USER_ID).delete()
        db.commit()
        user = db.get(User, USER_ID)
        self.assertEqual(role_service.roles_for_user(db, user), ["student"])
        db.close()


class MeTests(RolesBase):
    def test_me_lists_roles_and_the_active_role(self):
        issued = self.issue_multi("advisor")
        res = self.client.get("/auth/me", headers=self.cookie(issued.token))
        self.assertEqual(res.status_code, 200, res.text)
        user = res.json()["user"]
        self.assertEqual(user["active_role"], "advisor")
        self.assertEqual(user["role"], "advisor")
        self.assertEqual(user["roles"], ["advisor", "staff"])
        self.assertIn("advisor.dashboard.access", user["permissions"])
        self.assertNotIn("staff.dashboard.access", user["permissions"])

    def test_single_role_user_lists_one_role(self):
        issued = self.issue()
        user = self.client.get("/auth/me", headers=self.cookie(issued.token)).json()["user"]
        self.assertEqual(user["roles"], ["student"])
        self.assertEqual(user["active_role"], "student")


class SwitchRoleTests(RolesBase):
    def _switch(self, issued, role, csrf=True):
        headers = dict(self.cookie(issued.token))
        if csrf:
            headers["X-CSRF-Token"] = issued.csrf_token
        return self.client.post("/auth/switch-role", json={"role": role}, headers=headers)

    def test_switch_issues_a_new_session_for_the_new_role(self):
        old = self.issue_multi("staff", method="sso")
        res = self._switch(old, "advisor")
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        self.assertEqual(body["role"], "advisor")
        self.assertEqual(body["active_role"], "advisor")
        self.assertEqual(body["roles"], ["advisor", "staff"])
        self.assertEqual(body["profile_id"], "advisor-profile-1")
        cookies = " ".join(res.headers.get_list("set-cookie"))
        self.assertIn(settings.SESSION_COOKIE_NAME + "=", cookies)
        claims = jwt.decode(body["access_token"], settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        self.assertEqual(claims["role"], "advisor")
        self.assertNotEqual(claims["jti"], old.jti)
        new_row = self.row(claims["jti"])
        self.assertEqual(new_row.active_role, "advisor")
        self.assertEqual(new_row.login_method, "sso")  # the way the person signed in is kept

    def test_switch_does_not_extend_the_absolute_limit(self):
        old = self.issue_multi("staff")
        body = self._switch(old, "advisor").json()
        claims = jwt.decode(body["access_token"], settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        old_row, new_row = self.row(old.jti), self.row(claims["jti"])
        self.assertEqual(new_row.expires_at.replace(tzinfo=None), old_row.expires_at.replace(tzinfo=None))
        self.assertEqual(int(claims["exp"]), int(old.expires_at.timestamp()))

    def test_old_session_is_revoked_and_new_one_works(self):
        old = self.issue_multi("staff")
        body = self._switch(old, "advisor").json()
        self.assertIsNotNone(self.row(old.jti).revoked_at)
        self.assertEqual(self.client.get("/probe", headers=self.cookie(old.token)).status_code, 401)
        res = self.client.get("/probe", headers={"Authorization": f"Bearer {body['access_token']}"})
        self.assertEqual(res.json()["role"], "advisor")

    def test_switch_writes_an_audit_row(self):
        old = self.issue_multi("staff")
        self._switch(old, "advisor")
        db = self.Session()
        entry = db.query(AuditLog).filter(AuditLog.action_code == "auth.switch_role").one()
        db.close()
        self.assertEqual(entry.target_id, str(MULTI_ID))
        self.assertEqual(entry.details, {"from": "staff", "to": "advisor"})
        self.assertEqual(entry.actor_role, "staff")

    def test_role_not_held_is_403(self):
        old = self.issue_multi("staff")
        res = self._switch(old, "admin")
        self.assertEqual(res.status_code, 403, res.text)
        self.assertIsNone(self.row(old.jti).revoked_at)

    def test_unknown_role_is_422(self):
        old = self.issue_multi("staff")
        self.assertEqual(self._switch(old, "janitor").status_code, 422)

    def test_same_role_changes_nothing(self):
        old = self.issue_multi("staff")
        res = self._switch(old, "staff")
        self.assertEqual(res.status_code, 200, res.text)
        self.assertFalse(res.json()["switched"])
        self.assertNotIn("set-cookie", {k.lower() for k in res.headers})
        self.assertIsNone(self.row(old.jti).revoked_at)

    def test_role_without_a_profile_is_409(self):
        db = self.Session()
        db.add(UserRole(user_id=ADMIN_ID, role="staff"))
        db.commit()
        db.close()
        token = self.issue(user_id=ADMIN_ID, email="admin@email.kmutnb.ac.th", role="admin")
        with patch.object(auth_router, "_profile_for_role", return_value=None):
            res = self._switch(token, "staff")
        self.assertEqual(res.status_code, 409, res.text)

    def test_cookie_switch_needs_the_csrf_header(self):
        old = self.issue_multi("staff")
        self.assertEqual(self._switch(old, "advisor", csrf=False).status_code, 403)

    def test_legacy_token_cannot_switch(self):
        token = create_access_token(profile_id="staff-profile-1", email=MULTI_EMAIL, role="staff")
        res = self.client.post(
            "/auth/switch-role", json={"role": "advisor"},
            headers={"Authorization": f"Bearer {token}"},
        )
        self.assertEqual(res.status_code, 409, res.text)

    def test_a_role_removed_after_login_stops_working(self):
        old = self.issue_multi("advisor")
        self.assertEqual(self.client.get("/probe", headers=self.cookie(old.token)).status_code, 200)
        db = self.Session()
        db.query(UserRole).filter(UserRole.user_id == MULTI_ID, UserRole.role == "advisor").delete()
        db.commit()
        db.close()
        self.assertEqual(self.client.get("/probe", headers=self.cookie(old.token)).status_code, 401)


class LoginRoleChoiceTests(RolesBase):
    def setUp(self):
        super().setUp()
        for target in ("app.core.rate_limit.get_redis", "app.services.otp_service.get_redis"):
            p = patch(target, new=AsyncMock(return_value=self.redis))
            p.start()
            self.addCleanup(p.stop)

    def _login(self):
        with (
            patch.object(auth_router, "_lookup_role", return_value=("staff", "staff-profile-1")),
            patch.object(auth_router, "verify_otp", new=AsyncMock(return_value=True)),
        ):
            return self.client.post("/auth/verify-otp", json={"email": MULTI_EMAIL, "otp": "123456"})

    def test_first_login_uses_the_primary_role(self):
        body = self._login().json()
        self.assertEqual(body["role"], "staff")
        self.assertEqual(body["roles"], ["advisor", "staff"])

    def test_next_login_starts_from_the_last_used_role(self):
        old = self.issue_multi("advisor")
        db = self.Session()
        run(session_service.revoke_session(db, old.jti))
        db.close()
        body = self._login().json()
        self.assertEqual(body["role"], "advisor")
        self.assertEqual(body["profile_id"], "advisor-profile-1")

    def test_last_used_role_that_is_gone_falls_back_to_the_primary(self):
        self.issue_multi("advisor")
        db = self.Session()
        db.query(UserRole).filter(UserRole.user_id == MULTI_ID, UserRole.role == "advisor").delete()
        db.commit()
        db.close()
        self.assertEqual(self._login().json()["role"], "staff")


class SsoRoleChoiceTests(RolesBase):
    def setUp(self):
        super().setUp()
        self.app.include_router(sso_router.router)
        self.client = TestClient(self.app, follow_redirects=False)

    def test_sso_login_also_starts_from_the_last_used_role(self):
        old = self.issue_multi("advisor")
        db = self.Session()
        run(session_service.revoke_session(db, old.jti))
        db.close()
        with (
            patch.object(sso_router, "_consume_state", new=AsyncMock(return_value={
                "verifier": "v", "nonce": "n", "browser": sso_router._digest("this-browser")})),
            patch.object(sso_service, "verify_id_token", return_value={"sub": "x"}),
            patch.object(sso_service, "missing_configuration", return_value=[]),
            patch.object(sso_service, "exchange_code_for_token", return_value={"access_token": "sso", "id_token": "tok"}),
            patch.object(sso_service, "fetch_user_info", return_value={"email": MULTI_EMAIL}),
            patch.object(sso_service, "candidate_emails", return_value=[MULTI_EMAIL]),
            patch.object(sso_router, "_lookup_role", return_value=("staff", "staff-profile-1")),
        ):
            res = self.client.get("/auth/sso/callback", params={"code": "c", "state": "s"},
                                  headers={"Cookie": f"{sso_router.STATE_COOKIE_NAME}=this-browser"})
        from urllib.parse import parse_qs
        fragment = parse_qs(res.headers["location"].split("#", 1)[1])
        self.assertEqual(fragment["role"], ["advisor"])
        self.assertEqual(fragment["profile_id"], ["advisor-profile-1"])


if __name__ == "__main__":
    unittest.main()
