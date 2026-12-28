"""R3 and R25: a student who is not approved yet.

They cannot sign in; a session they already have reaches only the profile and
sign-out routes, whatever the screen does.
"""

import json
import re
import unittest
from unittest.mock import AsyncMock, patch

from app.main import app as real_app
from app.models.academic_year import AcademicYear
from app.models.student import Student
from app.models.student_registration import StudentRegistration
from app.models.user import User
from app.models.user_role import UserRole
from app.routers import auth as auth_router
from app.routers import sso as sso_router
from app.services import sso_service
from tests.session_helpers import *  # noqa: F401,F403
from tests.session_helpers import Base2b

YEAR = UUID("e0000000-0000-4000-8000-000000000001")
OPEN_ROUTES = {
    ("GET", "/auth/me"), ("POST", "/auth/logout"), ("POST", "/auth/switch-role"),
    ("GET", "/me/profile"), ("PATCH", "/me/profile"),
}


class GateBase(Base2b):
    real_account_check = True
    real_eligibility_check = True
    status = "pending"

    def setUp(self):
        super().setUp()
        now = datetime.now(timezone.utc)
        db = self.Session()
        db.add(AcademicYear(year_id=YEAR, year_be=2569, year_ce=2026, semester=1, is_current=True,
                            created_at=now, updated_at=now))
        db.add(Student(id=1, student_id="6704062600001", user_id=USER_ID, email="s1@email.kmutnb.ac.th",
                       first_name="a", last_name="b", is_active=True, academic_year_id=YEAR,
                       eligibility_status=self.status))
        db.add(UserRole(user_id=USER_ID, role="student"))
        db.add(UserRole(user_id=ADMIN_ID, role="admin"))
        db.commit()
        db.close()
        for target in ("app.core.rate_limit.get_redis", "app.services.otp_service.get_redis"):
            p = patch(target, new=AsyncMock(return_value=self.redis))
            p.start()
            self.addCleanup(p.stop)

    def headers(self):
        return {"Authorization": f"Bearer {self.issue().token}"}


class EveryRouteTests(GateBase):
    status = "not_registered"

    def test_a_student_who_is_not_approved_is_refused_on_every_other_route(self):
        """Walks the real application, so a route added later is covered too."""
        real_app.dependency_overrides[get_db] = self.app.dependency_overrides[get_db]
        self.addCleanup(real_app.dependency_overrides.clear)
        client = TestClient(real_app)
        headers = self.headers()

        checked = 0
        # The published schema lists every route; "security" marks the signed-in ones.
        for template, operations in real_app.openapi()["paths"].items():
            path = re.sub(r"\{[^}]+\}", str(uuid4()), template)
            for method, operation in operations.items():
                method = method.upper()
                if not operation.get("security") or (method, template) in OPEN_ROUTES:
                    continue
                with self.subTest(method=method, path=template):
                    response = client.request(method, path, headers=headers)
                    self.assertEqual(response.status_code, 403, response.text)
                checked += 1
        self.assertGreater(checked, 40)

    def test_the_profile_stays_open(self):
        real_app.dependency_overrides[get_db] = self.app.dependency_overrides[get_db]
        self.addCleanup(real_app.dependency_overrides.clear)
        client = TestClient(real_app)
        headers = self.headers()
        for path in ("/me/profile", "/auth/me"):
            with self.subTest(path=path):
                self.assertNotEqual(client.get(path, headers=headers).status_code, 403)
        self.assertEqual(client.get("/auth/me", headers=headers).json()["user"]["eligibility_status"],
                         "not_registered")


class ApprovedTests(GateBase):
    status = "approved"

    def test_an_approved_student_passes(self):
        self.assertEqual(self.client.get("/probe", headers=self.headers()).status_code, 200)


class EarlierRoundTests(GateBase):
    """Making the next round current must not lock out the round before it (R21)."""

    status = "approved"

    def new_round(self, on_its_roster=None):
        now = datetime.now(timezone.utc)
        db = self.Session()
        db.query(AcademicYear).update({"is_current": False})
        year = uuid4()
        db.add(AcademicYear(year_id=year, year_be=2570, year_ce=2027, semester=1, is_current=True,
                            created_at=now, updated_at=now))
        if on_its_roster:
            db.add(Student(id=2, student_id="6704062600001", user_id=USER_ID, email="s1@email.kmutnb.ac.th",
                           first_name="a", last_name="b", is_active=True, academic_year_id=year,
                           eligibility_status=on_its_roster))
        db.commit()
        db.close()

    def probe(self):
        return self.client.get("/probe", headers=self.headers()).status_code

    def test_an_approved_student_of_the_round_before_keeps_access(self):
        self.new_round()
        self.assertEqual(self.probe(), 200)

    def test_no_current_round_does_not_lock_everyone_out(self):
        db = self.Session()
        db.query(AcademicYear).update({"is_current": False})
        db.commit()
        db.close()
        self.assertEqual(self.probe(), 200)

    def test_the_current_round_wins_over_an_older_approval(self):
        self.new_round(on_its_roster="not_registered")
        self.assertEqual(self.probe(), 403)


class OtherRoleTests(GateBase):
    def test_other_roles_are_not_touched(self):
        issued = self.issue(user_id=ADMIN_ID, email="admin@email.kmutnb.ac.th", role="admin")
        response = self.client.get("/probe", headers={"Authorization": f"Bearer {issued.token}"})
        self.assertEqual(response.status_code, 200)


class SsoSignInTests(GateBase):
    def setUp(self):
        super().setUp()
        self.app.include_router(sso_router.router)
        self.client = TestClient(self.app, follow_redirects=False)

    def test_sso_sends_a_waiting_student_back_with_the_code(self):
        with patch.object(sso_router, "_consume_state", new=AsyncMock(return_value={
                "verifier": "v", "nonce": "n", "browser": sso_router._digest("b")})), \
             patch.object(sso_service, "verify_id_token", return_value={"sub": "x"}), \
             patch.object(sso_service, "missing_configuration", return_value=[]), \
             patch.object(sso_service, "exchange_code_for_token",
                          return_value={"access_token": "a", "id_token": "t"}), \
             patch.object(sso_service, "fetch_user_info", return_value={}), \
             patch.object(sso_service, "candidate_emails", return_value=["s1@email.kmutnb.ac.th"]), \
             patch.object(sso_router, "_lookup_role", return_value=("student", "6704062600001")):
            response = self.client.get("/auth/sso/callback", params={"code": "c", "state": "s"},
                                       headers={"Cookie": f"{sso_router.STATE_COOKIE_NAME}=b"})
        self.assertIn("error=registration_pending", response.headers["location"])
        self.assertNotIn("registration_required", response.headers["location"])
        self.assertNotIn("cwie_session=", " ".join(response.headers.get_list("set-cookie")))


class SignInTests(GateBase):
    def sign_in(self):
        with patch.object(auth_router, "_lookup_role", return_value=("student", "6704062600001")), \
             patch.object(auth_router, "verify_otp", new=AsyncMock(return_value=True)):
            return self.client.post("/auth/verify-otp",
                                    json={"email": "s1@email.kmutnb.ac.th", "otp": "123456"})

    def set_status(self, value):
        db = self.Session()
        db.query(Student).filter_by(id=1).update({"eligibility_status": value})
        db.commit()
        db.close()

    def test_a_waiting_student_gets_the_message_and_no_session(self):
        response = self.sign_in()
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["detail"],
                         {"code": "registration_pending",
                          "message": "คำขอลงทะเบียนของคุณอยู่ระหว่างรออนุมัติ"})
        self.assertNotIn("cwie_session", response.cookies)
        self.assertEqual(self.sessions(), 0)

    def waiting_request(self, email="s1@email.kmutnb.ac.th"):
        db = self.Session()
        db.add(StudentRegistration(
            academic_year_id=YEAR, email=email, student_code="6704062600001", first_name="a", last_name="b",
            gpax=3, earned_credits=90, transcript_path="p", auto_check_passed=True,
        ))
        db.commit()
        db.close()

    def test_an_approved_student_signs_in(self):
        self.set_status("approved")
        self.assertEqual(self.sign_in().status_code, 200)

    def test_nobody_else_signs_in(self):
        for value in ("not_registered", "rejected"):
            with self.subTest(status=value):
                self.set_status(value)
                response = self.sign_in()
                self.assertEqual((response.status_code, response.json()["detail"]["code"]),
                                 (403, "registration_required"))
        self.assertEqual(self.sessions(), 0)

    def test_a_waiting_request_under_the_address_says_so(self):
        self.set_status("not_registered")
        self.waiting_request()
        self.assertEqual(self.sign_in().json()["detail"]["code"], "registration_pending")

    def test_dev_login_is_refused_too(self):
        from app.routers import dev_login

        self.app.include_router(dev_login.router)
        with patch.object(dev_login.settings, "DEV_LOGIN_ENABLED", True), \
             patch.object(dev_login.settings, "APP_ENV", "local"):
            response = self.client.post("/auth/dev/login", json={"email": "s1@email.kmutnb.ac.th"})
        self.assertEqual((response.status_code, response.json()["detail"]["code"]), (403, "registration_pending"))

    def sessions(self):
        db = self.Session()
        try:
            return db.query(UserSession).count()
        finally:
            db.close()


if __name__ == "__main__":
    unittest.main()
