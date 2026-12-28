"""Offline tests for Batch B3 admin core and the audit trail."""

import os
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
from uuid import UUID, uuid4

os.environ["PYTHONDONTWRITEBYTECODE"] = "1"

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool


@compiles(JSONB, "sqlite")
def _compile_jsonb_for_sqlite(type_, compiler, **kw):
    return "JSON"


from app import models  # noqa: E402,F401
from app.core.redis import RedisUnavailableError  # noqa: E402
from app.core.security import create_access_token  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.models.academic_year import AcademicYear  # noqa: E402
from app.models.audit_log import AuditLog  # noqa: E402
from app.models.company import Company  # noqa: E402
from app.models.mentor import Mentor  # noqa: E402
from app.models.user import User  # noqa: E402
from app.routers import admin as admin_router  # noqa: E402
from app.services.audit_service import record_audit  # noqa: E402


test_app = FastAPI()
test_app.include_router(admin_router.router)

CURRENT_YEAR_ID = UUID("c0000000-0000-4000-8000-000000000003")
ADMIN_USER_ID = UUID("b0000000-0000-4000-8000-0000000000a1")
TARGET_USER_ID = UUID("b0000000-0000-4000-8000-0000000000a2")
STAFF_USER_ID = UUID("b0000000-0000-4000-8000-0000000000a3")
MENTOR_USER_ID = UUID("b0000000-0000-4000-8000-0000000000a4")
MENTOR_ID = UUID("a0000000-0000-4000-8000-0000000000a4")
COMPANY_A_ID = UUID("d0000000-0000-4000-8000-0000000000a1")
COMPANY_B_ID = UUID("d0000000-0000-4000-8000-0000000000a2")
ADMIN_EMAIL = "admin@example.test"


class AdminCoreTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )

        @event.listens_for(self.engine, "connect")
        def _register_uuid_function(dbapi_connection, _record):
            dbapi_connection.create_function(
                "gen_random_uuid", 0, lambda: uuid4().hex
            )

        Base.metadata.create_all(self.engine)
        self.SessionLocal = sessionmaker(
            bind=self.engine, autoflush=False, autocommit=False
        )

        def override_get_db():
            db = self.SessionLocal()
            try:
                yield db
            finally:
                db.close()

        test_app.dependency_overrides[get_db] = override_get_db
        self.client = TestClient(test_app)
        self.addCleanup(test_app.dependency_overrides.pop, get_db, None)
        self.addCleanup(self.engine.dispose)
        self._seed()

    def _seed(self):
        db = self.SessionLocal()
        year = AcademicYear(
            year_id=CURRENT_YEAR_ID,
            year_be=2569,
            year_ce=2026,
            semester=1,
            is_current=True,
        )
        company_a = Company(
            company_id=COMPANY_A_ID,
            company_name="Admin Company A",
            is_active=True,
        )
        company_b = Company(
            company_id=COMPANY_B_ID,
            company_name="Admin Company B",
            is_active=True,
        )
        admin = User(
            user_id=ADMIN_USER_ID,
            email=ADMIN_EMAIL,
            role="admin",
            is_active=True,
            status="active",
        )
        target = User(
            user_id=TARGET_USER_ID,
            email="target@example.test",
            role="student",
            is_active=True,
            status="active",
        )
        staff = User(
            user_id=STAFF_USER_ID,
            email="staff@example.test",
            role="staff",
            is_active=True,
            status="active",
        )
        mentor_user = User(
            user_id=MENTOR_USER_ID,
            email="mentor@example.test",
            role="mentor",
            is_active=True,
            status="active",
        )
        mentor = Mentor(
            mentor_id=MENTOR_ID,
            user_id=mentor_user.user_id,
            academic_year_id=CURRENT_YEAR_ID,
            first_name="Mentor",
            last_name="Admin",
            company_id=None,
        )
        db.add_all(
            [
                year,
                company_a,
                company_b,
                admin,
                target,
                staff,
                mentor_user,
                mentor,
            ]
        )
        db.commit()
        db.close()

    def _headers(self, role, subject, email):
        token = create_access_token(
            profile_id=str(subject),
            email=email,
            role=role,
        )
        return {"Authorization": f"Bearer {token}"}

    def _admin_headers(self):
        return self._headers("admin", ADMIN_USER_ID, ADMIN_EMAIL)

    def _staff_headers(self):
        return self._headers("staff", STAFF_USER_ID, "staff@example.test")

    def _audit(self, action_code):
        db = self.SessionLocal()
        rows = (
            db.query(AuditLog)
            .filter(AuditLog.action_code == action_code)
            .all()
        )
        db.close()
        return rows

    # ------------------------------------------------------------------
    # users
    # ------------------------------------------------------------------
    def test_admin_users_list_and_filters(self):
        response = self.client.get(
            "/admin/users", headers=self._admin_headers()
        )
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual(body["total"], 4)
        self.assertEqual(len(body["items"]), 4)

        search = self.client.get(
            "/admin/users?search=target",
            headers=self._admin_headers(),
        )
        self.assertEqual(search.status_code, 200, search.text)
        self.assertEqual(
            [item["email"] for item in search.json()["items"]],
            ["target@example.test"],
        )

        by_role = self.client.get(
            "/admin/users?role=staff",
            headers=self._admin_headers(),
        )
        self.assertEqual(by_role.status_code, 200, by_role.text)
        self.assertEqual(
            [item["user_role"] for item in by_role.json()["items"]], ["staff"]
        )

        for role, subject, email in (
            ("student", TARGET_USER_ID, "target@example.test"),
            ("staff", STAFF_USER_ID, "staff@example.test"),
            ("advisor", uuid4(), "advisor@example.test"),
            ("mentor", MENTOR_ID, "mentor@example.test"),
        ):
            with self.subTest(role=role):
                blocked = self.client.get(
                    "/admin/users",
                    headers=self._headers(role, subject, email),
                )
                self.assertEqual(blocked.status_code, 403, blocked.text)

    def test_suspend_activate_and_audit(self):
        suspended = self.client.patch(
            f"/admin/users/{TARGET_USER_ID}/suspend",
            headers=self._admin_headers(),
        )
        self.assertEqual(suspended.status_code, 200, suspended.text)
        self.assertEqual(suspended.json()["status"], "suspended")
        self.assertFalse(suspended.json()["is_active"])

        suspend_logs = self._audit("admin.user.suspend")
        self.assertEqual(len(suspend_logs), 1)
        self.assertEqual(suspend_logs[0].target_id, str(TARGET_USER_ID))
        self.assertEqual(suspend_logs[0].actor_user_id, ADMIN_USER_ID)
        self.assertNotIn("otp", suspend_logs[0].details or {})

        activated = self.client.patch(
            f"/admin/users/{TARGET_USER_ID}/activate",
            headers=self._admin_headers(),
        )
        self.assertEqual(activated.status_code, 200, activated.text)
        self.assertEqual(activated.json()["status"], "active")
        self.assertTrue(activated.json()["is_active"])
        self.assertEqual(len(self._audit("admin.user.activate")), 1)

        own = self.client.patch(
            f"/admin/users/{ADMIN_USER_ID}/suspend",
            headers=self._admin_headers(),
        )
        self.assertEqual(own.status_code, 409, own.text)

        missing = self.client.patch(
            f"/admin/users/{uuid4()}/suspend",
            headers=self._admin_headers(),
        )
        self.assertEqual(missing.status_code, 404, missing.text)

        blocked = self.client.patch(
            f"/admin/users/{TARGET_USER_ID}/suspend",
            headers=self._staff_headers(),
        )
        self.assertEqual(blocked.status_code, 403, blocked.text)

    def test_reset_otp_and_audit(self):
        with patch(
            "app.services.admin_service.revoke_otp",
            new=AsyncMock(return_value=None),
        ), patch(
            "app.services.admin_service.clear_lockout",
            new=AsyncMock(return_value=None),
        ) as cleared:
            response = self.client.post(
                f"/admin/users/{TARGET_USER_ID}/reset-otp",
                headers=self._admin_headers(),
            )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertIn("ยกเลิก OTP", response.json()["message"])
        cleared.assert_awaited_once_with("target@example.test")
        logs = self._audit("admin.user.reset_otp")
        self.assertEqual(len(logs), 1)
        self.assertNotIn("otp", logs[0].details or {})

        blocked = self.client.post(
            f"/admin/users/{TARGET_USER_ID}/reset-otp",
            headers=self._staff_headers(),
        )
        self.assertEqual(blocked.status_code, 403, blocked.text)

        with patch(
            "app.services.admin_service.revoke_otp",
            new=AsyncMock(side_effect=RedisUnavailableError("down")),
        ):
            down = self.client.post(
                f"/admin/users/{TARGET_USER_ID}/reset-otp",
                headers=self._admin_headers(),
            )
        self.assertEqual(down.status_code, 503, down.text)
        failed = [
            row
            for row in self._audit("admin.user.reset_otp")
            if row.status == "failure"
        ]
        self.assertEqual(len(failed), 1)
        self.assertEqual(failed[0].details, {"reason": "redis_unavailable"})

    # ------------------------------------------------------------------
    # mentors / rbac
    # ------------------------------------------------------------------
    def test_mentor_company_assignment_and_audit(self):
        response = self.client.patch(
            f"/admin/mentors/{MENTOR_ID}/company",
            json={"company_id": str(COMPANY_A_ID)},
            headers=self._admin_headers(),
        )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["company_name"], "Admin Company A")
        self.assertEqual(response.json()["company_id"], str(COMPANY_A_ID))
        logs = self._audit("admin.mentor.company")
        self.assertEqual(len(logs), 1)
        self.assertEqual(logs[0].target_id, str(MENTOR_ID))
        self.assertNotIn("otp", logs[0].details or {})

        missing_mentor = self.client.patch(
            f"/admin/mentors/{uuid4()}/company",
            json={"company_id": str(COMPANY_A_ID)},
            headers=self._admin_headers(),
        )
        self.assertEqual(missing_mentor.status_code, 404, missing_mentor.text)

        missing_company = self.client.patch(
            f"/admin/mentors/{MENTOR_ID}/company",
            json={"company_id": str(uuid4())},
            headers=self._admin_headers(),
        )
        self.assertEqual(missing_company.status_code, 404, missing_company.text)

        blocked = self.client.patch(
            f"/admin/mentors/{MENTOR_ID}/company",
            json={"company_id": str(COMPANY_A_ID)},
            headers=self._staff_headers(),
        )
        self.assertEqual(blocked.status_code, 403, blocked.text)

    def test_rbac_matrix_and_role_guard(self):
        response = self.client.get(
            "/admin/rbac-matrix", headers=self._admin_headers()
        )
        self.assertEqual(response.status_code, 200, response.text)
        roles = {row["role_name"]: row["permissions"] for row in response.json()["roles"]}
        self.assertIn("admin.users.manage", roles["admin"])
        self.assertIn("mentor.evaluation.submit", roles["mentor"])
        self.assertIn("student.timesheets.submit", roles["student"])

        blocked = self.client.get(
            "/admin/rbac-matrix", headers=self._staff_headers()
        )
        self.assertEqual(blocked.status_code, 403, blocked.text)

    # ------------------------------------------------------------------
    # audit log API
    # ------------------------------------------------------------------
    def test_audit_log_filters_pagination_and_csv(self):
        self.client.patch(
            f"/admin/users/{TARGET_USER_ID}/suspend",
            headers=self._admin_headers(),
        )
        self.client.patch(
            f"/admin/users/{TARGET_USER_ID}/activate",
            headers=self._admin_headers(),
        )

        listing = self.client.get(
            "/admin/audit-logs?page=1&page_size=1",
            headers=self._admin_headers(),
        )
        self.assertEqual(listing.status_code, 200, listing.text)
        body = listing.json()
        self.assertEqual(body["total"], 2)
        self.assertEqual(len(body["items"]), 1)

        filtered = self.client.get(
            "/admin/audit-logs?action_code=admin.user.suspend",
            headers=self._admin_headers(),
        )
        self.assertEqual(filtered.status_code, 200, filtered.text)
        self.assertEqual(filtered.json()["total"], 1)
        self.assertEqual(
            filtered.json()["items"][0]["action_code"],
            "admin.user.suspend",
        )

        by_actor = self.client.get(
            f"/admin/audit-logs?actor_user_id={ADMIN_USER_ID}",
            headers=self._admin_headers(),
        )
        self.assertEqual(by_actor.status_code, 200, by_actor.text)
        self.assertEqual(by_actor.json()["total"], 2)

        csv_response = self.client.get(
            "/admin/audit-logs/export",
            headers=self._admin_headers(),
        )
        self.assertEqual(csv_response.status_code, 200, csv_response.text)
        self.assertIn("text/csv", csv_response.headers["content-type"])
        self.assertIn("admin.user.suspend", csv_response.text)

        blocked = self.client.get(
            "/admin/audit-logs", headers=self._staff_headers()
        )
        self.assertEqual(blocked.status_code, 403, blocked.text)
        blocked_csv = self.client.get(
            "/admin/audit-logs/export", headers=self._staff_headers()
        )
        self.assertEqual(blocked_csv.status_code, 403, blocked_csv.text)

    def test_audit_sanitizes_sensitive_details(self):
        db = self.SessionLocal()
        record_audit(
            db,
            {"sub": str(ADMIN_USER_ID), "email": ADMIN_EMAIL, "role": "admin"},
            SimpleNamespace(client=SimpleNamespace(host="127.0.0.1")),
            "test.sensitive",
            target_type="test",
            target_id="1",
            details={
                "otp": "123456",
                "password": "secret",
                "token": "abc",
                "api_key": "key",
                "safe": "ok",
                "nested": {"secret": "x", "value": 1},
            },
        )
        rows = (
            db.query(AuditLog)
            .filter(AuditLog.action_code == "test.sensitive")
            .all()
        )
        db.close()
        self.assertEqual(len(rows), 1)
        self.assertEqual(
            rows[0].details,
            {"safe": "ok", "nested": {"value": 1}},
        )


class AuditHookSourceTests(unittest.TestCase):
    def test_listed_actions_are_hooked(self):
        root = Path(__file__).resolve().parents[1]
        expected = {
            "app/routers/staff_registration.py": [
                "registration.approve",
                "registration.reject",
            ],
            "app/routers/staff_application.py": [
                "application.interview",
                "application.interview_result",
                "application.offer",
                "application.not_chosen",
                "application.step_back",
            ],
            "app/routers/advisor_assignment.py": [
                "assignment.create",
            ],
            "app/routers/mentor.py": [
                "evaluation.submit",
            ],
            "app/routers/weekly_diary.py": [
                "timesheet.review",
            ],
            "app/routers/admin.py": [
                "admin.user.suspend",
                "admin.user.activate",
                "admin.user.reset_otp",
                "admin.mentor.company",
            ],
        }
        for relative, actions in expected.items():
            source = (root / relative).read_text(encoding="utf-8")
            for action in actions:
                self.assertIn(
                    action,
                    source,
                    f"{relative} does not write {action}",
                )


if __name__ == "__main__":
    unittest.main()
