"""R12: a role added as a second role counts wherever accounts are listed by role."""

import unittest

from app.models.user import User
from app.models.user_role import UserRole
from app.services.role_service import holds_role
from tests.roles_helpers import MULTI_ID, RolesBase
from tests.session_helpers import *  # noqa: F401,F403


class HoldsRoleTests(RolesBase):
    def ids(self, role):
        db = self.Session()
        try:
            return {row.user_id for row in db.query(User).filter(holds_role(role))}
        finally:
            db.close()

    def test_a_second_role_is_found(self):
        self.assertIn(MULTI_ID, self.ids("advisor"))  # primary role is staff
        self.assertIn(MULTI_ID, self.ids("staff"))

    def test_the_old_column_counts_only_without_user_roles_rows(self):
        db = self.Session()
        db.query(UserRole).filter(UserRole.user_id == MULTI_ID, UserRole.role == "staff").delete()
        db.commit()
        db.close()
        self.assertNotIn(MULTI_ID, self.ids("staff"))  # users.role still says staff
        db = self.Session()
        db.query(UserRole).filter(UserRole.user_id == MULTI_ID).delete()
        db.commit()
        db.close()
        self.assertIn(MULTI_ID, self.ids("staff"))


if __name__ == "__main__":
    unittest.main()
