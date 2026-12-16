"""Module 2d: the local-only dev login (CLAUDE.md R11)."""

import unittest
from types import SimpleNamespace

from app.models.user_role import UserRole  # noqa: E402
from app.routers import dev_login as dev_login_router  # noqa: E402
from tests.session_helpers import *  # noqa: F401,F403
from tests.session_helpers import Base2b, run  # noqa: F401


class DevLoginTests(Base2b):
    def setUp(self):
        super().setUp()
        self.app.include_router(dev_login_router.router)
        db = self.Session()
        db.add_all([UserRole(user_id=USER_ID, role="student"), UserRole(user_id=ADMIN_ID, role="admin")])
        db.commit()
        db.close()
        p = patch.object(auth_router, "_profile_for_role", side_effect=lambda db, role, user: SimpleNamespace(
            id=1, student_id="6500000001"))
        p.start()
        self.addCleanup(p.stop)

    def on(self):
        return patch.multiple(settings, APP_ENV="local", DEV_LOGIN_ENABLED=True)

    def test_it_does_not_exist_unless_enabled(self):
        self.assertEqual(self.client.get("/auth/dev/users").status_code, 404)
        self.assertEqual(
            self.client.post("/auth/dev/login", json={"email": "s1@email.kmutnb.ac.th"}).status_code, 404
        )

    def test_the_flag_alone_is_not_enough(self):
        with patch.multiple(settings, APP_ENV="production", DEV_LOGIN_ENABLED=True):
            self.assertEqual(self.client.get("/auth/dev/users").status_code, 404)

    def test_it_lists_the_seeded_accounts_with_their_roles(self):
        with self.on():
            res = self.client.get("/auth/dev/users")
        self.assertEqual(res.status_code, 200, res.text)
        by_email = {u["email"]: u for u in res.json()["users"]}
        self.assertEqual(by_email["s1@email.kmutnb.ac.th"]["roles"], ["student"])
        self.assertEqual(by_email["admin@email.kmutnb.ac.th"]["roles"], ["admin"])

    def test_picking_an_account_starts_a_dev_session(self):
        with self.on():
            res = self.client.post("/auth/dev/login", json={"email": "s1@email.kmutnb.ac.th"},
                                   headers={"User-Agent": "dev-test"})
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        self.assertEqual(body["role"], "student")
        self.assertIn(settings.SESSION_COOKIE_NAME + "=", " ".join(res.headers.get_list("set-cookie")))
        claims = jwt.decode(body["access_token"], settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        row = self.row(claims["jti"])
        self.assertEqual(row.login_method, "dev")
        self.assertEqual(row.user_id, USER_ID)

    def test_a_role_the_account_does_not_hold_is_refused(self):
        with self.on():
            res = self.client.post("/auth/dev/login", json={"email": "s1@email.kmutnb.ac.th", "role": "admin"})
        self.assertEqual(res.status_code, 403, res.text)

    def test_unknown_account_is_404(self):
        with self.on():
            res = self.client.post("/auth/dev/login", json={"email": "nobody@email.kmutnb.ac.th"})
        self.assertEqual(res.status_code, 404)

    def test_a_disabled_account_cannot_be_picked(self):
        db = self.Session()
        db.query(User).filter(User.user_id == OTHER_ID).update({"is_active": False})
        db.commit()
        db.close()
        with self.on():
            res = self.client.post("/auth/dev/login", json={"email": "s2@email.kmutnb.ac.th"})
        self.assertEqual(res.status_code, 404)


if __name__ == "__main__":
    unittest.main()
