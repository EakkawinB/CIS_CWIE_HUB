"""Shared fixtures for the module 2c role tests (CLAUDE.md R6, R12, R19, R23)."""

import unittest
from types import SimpleNamespace

from tests.session_helpers import *  # noqa: F401,F403
from tests.session_helpers import Base2b, run  # noqa: F401
from app.models.user_role import UserRole  # noqa: E402
from app.routers import sso as sso_router  # noqa: E402
from app.services import sso_service  # noqa: E402
from app.services import role_service  # noqa: E402

MULTI_ID = UUID("c0000000-0000-4000-8000-0000000000b1")
MENTOR_ID = UUID("c0000000-0000-4000-8000-0000000000b2")
MULTI_EMAIL = "multi@email.kmutnb.ac.th"


def fake_profile(role):
    """Stand-in for the staff / advisor profile rows (not needed here)."""
    if role == "staff":
        return SimpleNamespace(staff_id="staff-profile-1")
    if role == "advisor":
        return SimpleNamespace(advisor_id="advisor-profile-1")
    return None


class RolesBase(Base2b):
    real_account_check = True

    def setUp(self):
        super().setUp()
        db = self.Session()
        db.add_all(
            [
                User(user_id=MULTI_ID, email=MULTI_EMAIL, role="staff",
                     is_active=True, status="active"),
                User(user_id=MENTOR_ID, email="mentor@example.com", role="mentor",
                     is_active=True, status="active"),
                UserRole(user_id=MULTI_ID, role="staff"),
                UserRole(user_id=MULTI_ID, role="advisor"),
                UserRole(user_id=MENTOR_ID, role="mentor"),
                UserRole(user_id=ADMIN_ID, role="admin"),
                UserRole(user_id=USER_ID, role="student"),
            ]
        )
        db.commit()
        db.close()
        p = patch.object(auth_router, "_profile_for_role", side_effect=lambda db, role, user: fake_profile(role))
        p.start()
        self.addCleanup(p.stop)

    def issue_multi(self, role="staff", method="otp"):
        return self.issue(user_id=MULTI_ID, email=MULTI_EMAIL, role=role, method=method)

    def db_roles(self, user_id):
        db = self.Session()
        try:
            return sorted(r.role for r in db.query(UserRole).filter(UserRole.user_id == user_id))
        finally:
            db.close()

    def primary(self, user_id):
        db = self.Session()
        try:
            return db.query(User).filter(User.user_id == user_id).one().role
        finally:
            db.close()

    def admin_headers(self):
        token = create_access_token(profile_id=str(ADMIN_ID), email="admin@email.kmutnb.ac.th", role="admin")
        return {"Authorization": f"Bearer {token}"}
