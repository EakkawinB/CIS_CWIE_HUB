"""Module 2c: Admin role changes (CLAUDE.md R12, R19, R23)."""

import unittest

from tests.roles_helpers import *  # noqa: F401,F403
from tests.roles_helpers import RolesBase, MULTI_ID, MENTOR_ID  # noqa: F401


class AdminRoleChangeTests(RolesBase):
    def _add(self, user_id, role):
        return self.client.post(f"/admin/users/{user_id}/roles", json={"role": role}, headers=self.admin_headers())

    def _remove(self, user_id, role):
        return self.client.delete(f"/admin/users/{user_id}/roles/{role}", headers=self.admin_headers())

    def test_add_a_role_to_a_staff_member(self):
        res = self._add(MULTI_ID, "admin")
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["roles"], ["advisor", "staff", "admin"])
        self.assertEqual(self.db_roles(MULTI_ID), ["admin", "advisor", "staff"])
        db = self.Session()
        entry = db.query(AuditLog).filter(AuditLog.action_code == "admin.user.role_add").one()
        db.close()
        self.assertEqual(entry.details["role"], "admin")

    def test_a_student_cannot_get_a_second_role(self):
        res = self._add(USER_ID, "staff")
        self.assertEqual(res.status_code, 409, res.text)
        self.assertEqual(self.db_roles(USER_ID), ["student"])

    def test_nobody_can_become_a_mentor_or_student_on_top_of_another_role(self):
        self.assertEqual(self._add(MULTI_ID, "student").status_code, 409)
        self.assertEqual(self._add(MULTI_ID, "mentor").status_code, 409)

    def test_duplicate_role_is_409(self):
        self.assertEqual(self._add(MULTI_ID, "staff").status_code, 409)

    def test_unknown_role_is_422(self):
        self.assertEqual(self._add(MULTI_ID, "janitor").status_code, 422)

    def test_unknown_user_is_404(self):
        self.assertEqual(self._add(uuid4(), "staff").status_code, 404)

    def test_remove_a_role(self):
        res = self._remove(MULTI_ID, "advisor")
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["roles"], ["staff"])
        db = self.Session()
        self.assertEqual(db.query(AuditLog).filter(AuditLog.action_code == "admin.user.role_remove").count(), 1)
        db.close()

    def test_removing_the_primary_role_moves_users_role_to_another_held_role(self):
        self.assertEqual(self.primary(MULTI_ID), "staff")
        self.assertEqual(self._remove(MULTI_ID, "staff").status_code, 200)
        self.assertEqual(self.primary(MULTI_ID), "advisor")

    def test_the_last_role_cannot_be_removed(self):
        res = self._remove(MENTOR_ID, "mentor")
        self.assertEqual(res.status_code, 409, res.text)
        self.assertEqual(self.db_roles(MENTOR_ID), ["mentor"])

    def test_removing_a_role_the_user_does_not_hold_is_404(self):
        self.assertEqual(self._remove(MULTI_ID, "admin").status_code, 404)

    def test_an_admin_cannot_remove_their_own_admin_role(self):
        db = self.Session()
        db.add(UserRole(user_id=ADMIN_ID, role="staff"))
        db.commit()
        db.close()
        res = self._remove(ADMIN_ID, "admin")
        self.assertEqual(res.status_code, 409, res.text)
        self.assertIn("admin", self.db_roles(ADMIN_ID))

    def test_only_admin_may_change_roles(self):
        issued = self.issue_multi("staff")
        res = self.client.post(
            f"/admin/users/{USER_ID}/roles", json={"role": "staff"},
            headers={"Authorization": f"Bearer {issued.token}"},
        )
        self.assertEqual(res.status_code, 403)


if __name__ == "__main__":
    unittest.main()
