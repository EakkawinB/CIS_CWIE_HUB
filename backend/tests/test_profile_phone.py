"""Module 2e: the optional phone number on users.phone and who may see it
(CLAUDE.md R22 point 12, R23 point 5). Offline: SQLite and a fake Redis.
"""

import json
import unittest

from app.models.advisor import Advisor
from app.models.advisor_assignment import AdvisorStudentAssignment
from app.models.student import Student
from app.models.user_role import UserRole
from app.routers import profile as profile_router  # noqa: E402
from app.services import phone_service
from tests.session_helpers import *  # noqa: F401,F403
from tests.session_helpers import Base2b, run  # noqa: F401

STUDENT = UUID("d0000000-0000-4000-8000-000000000001")       # the person whose phone is read
OTHER_STUDENT = UUID("d0000000-0000-4000-8000-000000000002")
ADVISOR = UUID("d0000000-0000-4000-8000-000000000003")        # assigned to STUDENT
STRANGER_ADVISOR = UUID("d0000000-0000-4000-8000-000000000004")
STAFF = UUID("d0000000-0000-4000-8000-000000000005")
MENTOR = UUID("d0000000-0000-4000-8000-000000000006")
ADMIN = UUID("d0000000-0000-4000-8000-000000000007")
STAFF_ADVISOR = UUID("d0000000-0000-4000-8000-000000000008")  # holds staff + advisor, assigned to nobody
PHONE = "081-234-5678"


class PhoneBase(Base2b):
    real_account_check = True

    def setUp(self):
        super().setUp()
        self.app.include_router(profile_router.router)
        db = self.Session()
        year = uuid4()
        users = [
            (STUDENT, "student", "stu@email.kmutnb.ac.th", PHONE),
            (OTHER_STUDENT, "student", "stu2@email.kmutnb.ac.th", "089-999-9999"),
            (ADVISOR, "advisor", "adv@email.kmutnb.ac.th", None),
            (STRANGER_ADVISOR, "advisor", "adv2@email.kmutnb.ac.th", None),
            (STAFF, "staff", "staff@email.kmutnb.ac.th", None),
            (MENTOR, "mentor", "mentor@example.com", None),
            (ADMIN, "admin", "root@email.kmutnb.ac.th", None),
            (STAFF_ADVISOR, "staff", "both@email.kmutnb.ac.th", None),
        ]
        for uid, role, email, phone in users:
            db.add(User(user_id=uid, email=email, role=role, is_active=True, status="active", phone=phone))
            db.add(UserRole(user_id=uid, role=role))
        db.add(UserRole(user_id=STAFF_ADVISOR, role="advisor"))
        student = Student(student_id="6900000000001", user_id=STUDENT, email="stu@email.kmutnb.ac.th",
                          first_name="A", last_name="B", is_active=True, academic_year_id=year)
        other = Student(student_id="6900000000002", user_id=OTHER_STUDENT, email="stu2@email.kmutnb.ac.th",
                        first_name="C", last_name="D", is_active=True, academic_year_id=year)
        advisor = Advisor(advisor_id=uuid4(), user_id=ADVISOR, first_name="X", last_name="Y")
        stranger = Advisor(advisor_id=uuid4(), user_id=STRANGER_ADVISOR, first_name="X2", last_name="Y2")
        both = Advisor(advisor_id=uuid4(), user_id=STAFF_ADVISOR, first_name="X3", last_name="Y3")
        db.add_all([student, other, advisor, stranger, both])
        db.flush()
        db.add(AdvisorStudentAssignment(student_id=student.id, advisor_id=advisor.advisor_id))
        db.commit()
        db.close()

    def as_user(self, uid, role=None):
        db = self.Session()
        user = db.get(User, uid)
        email = user.email
        db.close()
        return self.issue(user_id=uid, email=email, role=role or {
            STUDENT: "student", OTHER_STUDENT: "student", ADVISOR: "advisor",
            STRANGER_ADVISOR: "advisor", STAFF: "staff", MENTOR: "mentor", ADMIN: "admin",
            STAFF_ADVISOR: "staff"}[uid])

    def bearer(self, issued):
        return {"Authorization": f"Bearer {issued.token}"}

    def phone_in_db(self, uid):
        db = self.Session()
        try:
            return db.get(User, uid).phone
        finally:
            db.close()


class CanViewPhoneTests(PhoneBase):
    def can(self, viewer, role, target):
        db = self.Session()
        try:
            return phone_service.can_view_phone(db, db.get(User, viewer), role, db.get(User, target))
        finally:
            db.close()

    def test_everyone_sees_their_own_number(self):
        for uid, role in ((STUDENT, "student"), (MENTOR, "mentor"), (ADMIN, "admin"), (ADVISOR, "advisor")):
            self.assertTrue(self.can(uid, role, uid), role)

    def test_staff_see_every_account(self):
        self.assertTrue(self.can(STAFF, "staff", STUDENT))
        self.assertTrue(self.can(STAFF, "staff", OTHER_STUDENT))

    def test_the_assigned_advisor_sees_the_student(self):
        self.assertTrue(self.can(ADVISOR, "advisor", STUDENT))

    def test_another_advisor_does_not(self):
        self.assertFalse(self.can(ADVISOR, "advisor", OTHER_STUDENT))
        self.assertFalse(self.can(STRANGER_ADVISOR, "advisor", STUDENT))

    def test_a_student_does_not_see_another_student(self):
        self.assertFalse(self.can(OTHER_STUDENT, "student", STUDENT))

    def test_a_mentor_does_not_yet(self):
        # Until mentor_assignments exists (module 4) no mentor is linked to a
        # student, so nothing may be shown.
        self.assertFalse(self.can(MENTOR, "mentor", STUDENT))

    def test_admin_is_not_staff(self):
        self.assertFalse(self.can(ADMIN, "admin", STUDENT))

    def test_the_active_role_decides_not_every_role_held(self):
        self.assertTrue(self.can(STAFF_ADVISOR, "staff", STUDENT))
        self.assertFalse(self.can(STAFF_ADVISOR, "advisor", STUDENT))


class OwnProfileTests(PhoneBase):
    def test_get_returns_the_own_number_and_roles(self):
        res = self.client.get("/me/profile", headers=self.bearer(self.as_user(STUDENT)))
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        self.assertEqual(body["phone"], PHONE)
        self.assertEqual(body["email"], "stu@email.kmutnb.ac.th")
        self.assertEqual(body["roles"], ["student"])
        self.assertEqual(body["active_role"], "student")

    def test_a_missing_number_is_null(self):
        res = self.client.get("/me/profile", headers=self.bearer(self.as_user(STAFF)))
        self.assertIsNone(res.json()["phone"])

    def test_every_role_can_set_a_number(self):
        for uid in (STUDENT, ADVISOR, STAFF, MENTOR, ADMIN):
            res = self.client.patch("/me/profile", json={"phone": "02 555 0100"},
                                    headers=self.bearer(self.as_user(uid)))
            self.assertEqual(res.status_code, 200, (uid, res.text))
            self.assertEqual(self.phone_in_db(uid), "02 555 0100")

    def test_formats_people_write_are_accepted_and_trimmed(self):
        for given, stored in (
            ("  081-234-5678 ", "081-234-5678"),
            ("+66 81 234 5678", "+66 81 234 5678"),
            ("(02) 555-0100", "(02) 555-0100"),
            ("0812345678", "0812345678"),
        ):
            res = self.client.patch("/me/profile", json={"phone": given},
                                    headers=self.bearer(self.as_user(OTHER_STUDENT)))
            self.assertEqual(res.status_code, 200, (given, res.text))
            self.assertEqual(self.phone_in_db(OTHER_STUDENT), stored)

    def test_empty_clears_the_number(self):
        for given in ("", "   ", None):
            self.client.patch("/me/profile", json={"phone": "0812345678"}, headers=self.bearer(self.as_user(STUDENT)))
            res = self.client.patch("/me/profile", json={"phone": given}, headers=self.bearer(self.as_user(STUDENT)))
            self.assertEqual(res.status_code, 200, (given, res.text))
            self.assertIsNone(self.phone_in_db(STUDENT))

    def test_bad_numbers_are_refused_and_nothing_changes(self):
        for bad in ("call me", "081-234-ABCD", "123", "<script>alert(1)</script>", "0" * 40,
                    "+66+66 81 234 5678", "081 234 5678; drop table users"):
            res = self.client.patch("/me/profile", json={"phone": bad}, headers=self.bearer(self.as_user(STUDENT)))
            self.assertEqual(res.status_code, 422, (bad, res.text))
        self.assertEqual(self.phone_in_db(STUDENT), PHONE)

    def test_only_the_phone_can_be_changed_here(self):
        res = self.client.patch("/me/profile", json={"phone": "0812345678", "email": "x@kmutnb.ac.th"},
                                headers=self.bearer(self.as_user(STUDENT)))
        self.assertEqual(res.status_code, 422, res.text)
        res = self.client.patch("/me/profile", json={"role": "admin"}, headers=self.bearer(self.as_user(STUDENT)))
        self.assertEqual(res.status_code, 422)

    def test_the_change_is_audited_without_the_number(self):
        self.client.patch("/me/profile", json={"phone": "0899999999"}, headers=self.bearer(self.as_user(STUDENT)))
        db = self.Session()
        entry = db.query(AuditLog).filter(AuditLog.action_code == "profile.phone_update").one()
        db.close()
        self.assertEqual(entry.target_id, str(STUDENT))
        self.assertNotIn("0899999999", json.dumps(entry.details or {}))
        self.assertEqual(entry.details, {"cleared": False})

    def test_a_cookie_session_needs_the_csrf_header_to_write(self):
        issued = self.as_user(STUDENT)
        res = self.client.patch("/me/profile", json={"phone": "0811111111"}, headers=self.cookie(issued.token))
        self.assertEqual(res.status_code, 403)
        ok = self.client.patch("/me/profile", json={"phone": "0811111111"},
                               headers={**self.cookie(issued.token), "X-CSRF-Token": issued.csrf_token})
        self.assertEqual(ok.status_code, 200, ok.text)

    def test_login_is_required(self):
        self.assertEqual(self.client.get("/me/profile").status_code, 401)
        self.assertEqual(self.client.patch("/me/profile", json={"phone": "0811111111"}).status_code, 401)


class SeeOthersTests(PhoneBase):
    def get(self, viewer_issued, target):
        return self.client.get(f"/users/{target}/phone", headers=self.bearer(viewer_issued))

    def test_staff_get_the_number(self):
        res = self.get(self.as_user(STAFF), STUDENT)
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json(), {"user_id": str(STUDENT), "phone": PHONE})

    def test_the_assigned_advisor_gets_the_number(self):
        self.assertEqual(self.get(self.as_user(ADVISOR), STUDENT).json()["phone"], PHONE)

    def test_a_person_with_no_number_gives_null(self):
        db = self.Session()
        db.get(User, STUDENT).phone = None
        db.commit()
        db.close()
        self.assertIsNone(self.get(self.as_user(STAFF), STUDENT).json()["phone"])

    def test_nobody_else_gets_it(self):
        for viewer in (self.as_user(STRANGER_ADVISOR), self.as_user(OTHER_STUDENT),
                       self.as_user(MENTOR), self.as_user(ADMIN)):
            res = self.get(viewer, STUDENT)
            self.assertEqual(res.status_code, 403, res.text)
            self.assertNotIn(PHONE, res.text)

    def test_a_dual_role_account_gets_it_only_while_acting_as_staff(self):
        self.assertEqual(self.get(self.as_user(STAFF_ADVISOR, "staff"), STUDENT).status_code, 200)
        self.assertEqual(self.get(self.as_user(STAFF_ADVISOR, "advisor"), STUDENT).status_code, 403)

    def test_unknown_account_is_404_for_staff(self):
        self.assertEqual(self.get(self.as_user(STAFF), uuid4()).status_code, 404)

    def test_unknown_account_looks_the_same_to_everyone_else(self):
        self.assertEqual(self.get(self.as_user(OTHER_STUDENT), uuid4()).status_code, 403)

    def test_login_is_required(self):
        self.assertEqual(self.client.get(f"/users/{STUDENT}/phone").status_code, 401)

    def test_other_endpoints_do_not_leak_the_number(self):
        admin_list = self.client.get("/admin/users", headers=self.bearer(self.as_user(ADMIN)))
        self.assertEqual(admin_list.status_code, 200, admin_list.text)
        self.assertNotIn(PHONE, admin_list.text)
        me = self.client.get("/auth/me", headers=self.bearer(self.as_user(OTHER_STUDENT)))
        self.assertNotIn(PHONE, me.text)


if __name__ == "__main__":
    unittest.main()
