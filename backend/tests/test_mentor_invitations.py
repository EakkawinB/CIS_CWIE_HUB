"""Mentor invitations, accepting one, and what a mentor may then see (R5, R12, R32, R36).

Offline: in-memory SQLite, the service functions called directly.
"""

import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest import mock
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from tests.test_placement_confirm import STAFF, YEAR
from tests.test_advisor_changes import AdvisorTestCase

from app.core.security import create_access_token
from app.database import get_db
from app.models.audit_log import AuditLog
from app.models.mentor import Mentor
from app.models.mentor_assignment import MentorAssignment
from app.config import settings
from app.models.mentor_invitation import MentorInvitation
from app.models.user import User
from app.models.user_role import UserRole
from app.models.user_session import UserSession
from app.routers import mentor_invitation as invitation_router
from app.routers import public as public_router
from app.schemas.mentor_invitation import MentorDetails
from app.services import application_service, mentor_service, phone_service, session_service
from app.services import mentor_invitation_service as invitations
from app.services.role_service import roles_for_user
from tests.fake_redis import FakeRedis

EMAIL = "somporn@example.co.th"
DETAILS = {"first_name": "สมพร", "last_name": "รักงาน", "job_title": "Senior Developer", "email": EMAIL}


class MentorTestCase(AdvisorTestCase):
    """Students 1-3 are placed (from AdvisorTestCase) and have accounts."""

    def setUp(self):
        super().setUp()
        self.student_users = {}
        for number in (1, 2, 3):
            user = self.account(f"s{number}@email.kmutnb.ac.th", "student")
            self.students[number].user_id = user.user_id
            self.student_users[number] = user
        self.db.commit()

    def submit(self, student=1, **values):
        return invitations.submit_mentor(self.db, self.as_student(student), MentorDetails(**{**DETAILS, **values}))

    def row(self, student=1):
        internship = self.internship_of(student)
        return self.db.query(MentorInvitation).filter(
            MentorInvitation.internship_id == internship.internship_id,
        ).order_by(MentorInvitation.created_at.desc()).first()

    def internship_of(self, student):
        from app.models.internship import Internship
        return self.db.query(Internship).filter(Internship.student_id == student).one()

    def send(self, invitation=None):
        return invitations.issue_invitation(self.db, self.staff, (invitation or self.row()).invitation_id)

    def invited(self, student=1, **values):
        self.submit(student, **values)
        return self.send(self.row(student)).token

    def accept(self, token, signed_in=None):
        return invitations.accept_invitation(self.db, token, signed_in)

    def expire(self, invitation=None):
        invitation = invitation or self.row()
        invitation.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        self.db.commit()

    def code(self, status_code, code, call):
        detail = self.refused_with(status_code, call)
        self.assertEqual(detail["code"], code, detail)

    def account(self, email, role, active=True):
        user = User(user_id=uuid4(), email=email, role=role, is_active=active, status="active")
        self.db.add(user)
        self.db.commit()
        return user


class SubmitTests(MentorTestCase):
    def test_saves_a_request_waiting_for_review(self):
        answer = self.submit(email="SomPorn@Example.co.th")
        self.assertEqual((answer.invitation.status, answer.invitation.email), ("pending_review", EMAIL))
        self.assertTrue(answer.eligible)
        self.assertIsNone(answer.mentor)

    def test_needs_a_placement(self):
        self.internship_of(1).status = "closed"
        self.internship_of(1).closed_at = datetime.now(timezone.utc)
        self.internship_of(1).closed_by_staff_id = STAFF
        self.db.commit()
        self.assertFalse(invitations.get_student_mentor(self.db, self.as_student(1)).eligible)
        self.code(409, "no_placement", self.submit)

    def test_one_open_request_at_a_time(self):
        self.submit()
        self.code(409, "invitation_open", self.submit)

    def test_not_while_a_mentor_is_assigned(self):
        self.accept(self.invited())
        self.code(409, "has_mentor", lambda: self.submit(email="other@example.com"))
        mine = invitations.get_student_mentor(self.db, self.as_student(1))
        self.assertEqual((mine.mentor.name, mine.mentor.email), ("สมพร รักงาน", EMAIL))


class SendTests(MentorTestCase):
    def test_keeps_only_the_hash_for_seven_days(self):
        self.submit()
        sent = self.send()
        row = self.row()
        self.assertEqual(row.status, "sent")
        self.assertEqual(len(row.token_hash), 64)
        self.assertNotIn(sent.token, row.token_hash)
        self.assertEqual(row.expires_at - row.sent_at, timedelta(days=7))
        self.assertEqual(sent.email, EMAIL)

    def test_sending_again_voids_the_old_link(self):
        first = self.invited()
        second = self.send().token
        self.assertEqual(invitations.view_invitation(self.db, first).state, "invalid")
        self.assertEqual(invitations.view_invitation(self.db, second).state, "open")

    def test_refuses_an_address_that_belongs_to_someone_else(self):
        self.account("a@kmutnb.ac.th", "advisor")
        self.account("off@example.com", "mentor", active=False)
        self._student(4)  # on the roster, no account yet
        self.db.commit()
        taken = ["a@kmutnb.ac.th", "off@example.com", "s4@email.kmutnb.ac.th"]
        for number, address in enumerate(taken, start=1):
            with self.subTest(address):
                self.submit(number, email=address)
                invitation = self.row(number)
                self.code(409, "email_taken", lambda: self.send(invitation))
                self.assertEqual(self.row(number).status, "pending_review")

    def test_a_mail_that_fails_goes_back_to_review(self):
        self.submit()
        sent = self.send()
        invitations.return_to_review(self.db, sent.invitation_id, sent.token_hash)
        row = self.row()
        self.assertEqual((row.status, row.token_hash, row.sent_at, row.expires_at),
                         ("pending_review", None, None, None))

    def test_a_late_failure_leaves_a_newer_link_alone(self):
        self.submit()
        first = self.send()
        self.send()
        invitations.return_to_review(self.db, first.invitation_id, first.token_hash)
        self.assertEqual(self.row().status, "sent")

    def test_cancelling_frees_the_student_to_send_again(self):
        token = self.invited()
        invitations.cancel_invitation(self.db, self.row().invitation_id)
        self.assertEqual(invitations.view_invitation(self.db, token).state, "invalid")
        self.assertEqual(self.submit(email="next@example.com").invitation.status, "pending_review")

    def test_the_list_shows_expiry_and_the_request_for_a_new_link(self):
        token = self.invited()
        self.expire()
        invitations.request_new_link(self.db, token)
        [listed] = invitations.list_invitations(self.db)
        self.assertEqual((listed.status, listed.student_name, listed.assignment_id), ("expired", "A 1", None))
        self.assertIsNotNone(listed.resend_requested_at)
        self.send()
        self.assertIsNone(invitations.list_invitations(self.db)[0].resend_requested_at)

    def test_ending_a_mentor_needs_the_assignment_and_frees_the_student(self):
        self.accept(self.invited())
        [listed] = invitations.list_invitations(self.db)
        invitations.end_assignment(self.db, self.staff, listed.assignment_id, "ย้ายแผนก")
        row = self.db.query(MentorAssignment).one()
        self.assertEqual((row.status, row.end_reason, row.ended_by_staff_id), ("ended", "ย้ายแผนก", STAFF))
        self.assertEqual(self.submit(email="next@example.com").invitation.status, "pending_review")
        self.refused_with(409, lambda: invitations.end_assignment(self.db, self.staff, listed.assignment_id, "x"))


class ViewTests(MentorTestCase):
    def test_shows_who_and_where_without_accepting(self):
        self.assign([1])
        token = self.invited()
        view = invitations.view_invitation(self.db, token)
        self.assertEqual(
            (view.state, view.mentor_name, view.student_name, view.student_code, view.company_name,
             view.advisor_name, view.has_account, view.email),
            ("open", "สมพร รักงาน", "A 1", "6704062611231", "บริษัท ทดสอบ", "old Ajarn", False, EMAIL))
        self.assertIsNotNone(view.start_date)
        self.assertEqual(self.row().status, "sent")
        self.assertEqual(self.db.query(MentorAssignment).count(), 0)

    def test_a_dead_link_shows_no_student(self):
        token = self.invited()
        self.expire()
        for state, link in (("expired", token), ("invalid", "nonsense")):
            with self.subTest(state):
                view = invitations.view_invitation(self.db, link)
                self.assertEqual(view.state, state)
                self.assertIsNone(view.student_name)
                self.assertIsNone(view.email)
        self.send()
        fresh = self.send().token
        self.accept(fresh)
        used = invitations.view_invitation(self.db, fresh)
        self.assertEqual((used.state, used.student_name), ("used", None))


class AcceptTests(MentorTestCase):
    def test_a_new_address_gets_an_account_and_the_assignment(self):
        token = self.invited()
        accepted = self.accept(token)
        self.assertTrue(accepted.new_account)
        user = self.db.get(User, accepted.user_id)
        self.assertEqual((user.email, user.role, roles_for_user(self.db, user)), (EMAIL, "mentor", ["mentor"]))
        self.assertEqual(self.db.query(UserRole).filter(UserRole.user_id == user.user_id).count(), 1)
        mentor = self.db.query(Mentor).one()
        self.assertEqual((mentor.mentor_id, mentor.company_id, mentor.job_title, mentor.academic_year_id),
                         (accepted.mentor_id, self.company.company_id, "Senior Developer", YEAR))
        self.assertEqual(self.row().status, "accepted")
        self.assertEqual(self.db.query(MentorAssignment).one().status, "active")
        self.code(409, "used", lambda: self.accept(token))

    def test_an_existing_mentor_must_be_signed_in_as_that_address(self):
        self.accept(self.invited())
        token = self.invited(2, first_name="Typed", last_name="Differently")
        for signed_in in (None, {"email": "else@example.com", "role": "mentor"},
                          {"email": EMAIL, "role": "staff"}):
            with self.subTest(signed_in=signed_in):
                # Not 401: the frontend reads that as "your session expired" (R23 item 18).
                self.code(409, "otp_required", lambda: self.accept(token, signed_in))

        company = self._company()
        position = self._position(company)
        self.internship_of(2).position_id = position.position_id
        self.db.commit()
        accepted = self.accept(token, {"email": EMAIL.upper(), "role": "mentor"})

        self.assertFalse(accepted.new_account)
        mentor = self.db.query(Mentor).one()
        self.assertEqual((mentor.first_name, mentor.company_id), ("สมพร", company.company_id))
        self.assertEqual(self.db.query(MentorAssignment).count(), 2)

    def test_saves_in_an_order_the_foreign_keys_accept(self):
        token = self.invited()
        # Postgres checks them; SQLite only when asked.
        self.db.connection().exec_driver_sql("PRAGMA foreign_keys=ON")
        self.assertTrue(self.accept(token).new_account)

    def failing_commit(self, constraint):
        error = IntegrityError("insert", {}, SimpleNamespace(diag=SimpleNamespace(constraint_name=constraint)))
        return mock.patch.object(self.db, "commit", side_effect=error)

    def test_only_a_known_collision_becomes_a_refusal(self):
        token = self.invited()
        for constraint, code in (("uq_mentor_assignments_active_internship", "has_mentor"),
                                 ("ix_users_email", "otp_required"),
                                 ("uq_mentors_user_id_academic_year", "retry")):
            with self.subTest(constraint), self.failing_commit(constraint):
                self.code(409, code, lambda: self.accept(token))
        with self.failing_commit("something_else"):
            self.refused_with(500, lambda: self.accept(token))
        with self.failing_commit("something_else"):
            self.refused_with(500, lambda: self.submit(2))
        with self.failing_commit("uq_mentor_invitations_open_internship"):
            self.code(409, "invitation_open", lambda: self.submit(2))

    def test_an_address_taken_after_sending_is_refused(self):
        token = self.invited()
        self.account(EMAIL, "advisor")
        self.code(409, "email_taken", lambda: self.accept(token))
        self.assertEqual(self.db.query(MentorAssignment).count(), 0)

    def test_an_expired_link_is_refused(self):
        token = self.invited()
        self.expire()
        self.code(409, "expired", lambda: self.accept(token))
        self.assertEqual(self.db.query(User).filter(User.email == EMAIL).count(), 0)

    def test_a_cancelled_placement_takes_its_mentor_and_open_invitations_with_it(self):
        self.accept(self.invited())
        second = self.invited(2, email="two@example.com")
        for number in (1, 2):
            internship = self.internship_of(number)
            internship.start_date = None  # not started, so it may be cancelled
            self.db.commit()
            application_service.cancel_placement(self.db, self.staff, internship.application_id, "บริษัทยกเลิก")

        self.assertEqual(self.db.query(MentorAssignment).one().status, "ended")
        self.assertEqual(self.row(2).status, "cancelled")
        self.code(404, "invalid", lambda: self.accept(second))


class EndpointTests(MentorTestCase):
    """The routes: what the public link may do, and what a failed mail leaves behind."""

    def setUp(self):
        super().setUp()
        app = FastAPI()
        app.include_router(public_router.router)
        app.include_router(invitation_router.router)
        sessions = sessionmaker(bind=self.db.get_bind(), autoflush=False)

        def override():
            db = sessions()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override
        app.dependency_overrides[public_router._limit_by_ip] = lambda: None
        patcher = mock.patch.object(session_service, "get_redis", new=mock.AsyncMock(return_value=FakeRedis()))
        patcher.start()
        self.addCleanup(patcher.stop)
        self.client = TestClient(app, base_url="https://testserver")  # the session cookie is Secure
        token = create_access_token(profile_id=str(STAFF), email="staff@kmutnb.ac.th", role="staff")
        self.as_staff = {"Authorization": f"Bearer {token}"}

    def send_over_http(self, delivered):
        mail = mock.AsyncMock(return_value=delivered)
        with mock.patch.object(invitation_router, "get_email_service", return_value=mock.Mock(send_notice=mail)):
            response = self.client.post(
                f"/staffs/mentor-invitations/{self.row().invitation_id}/send", headers=self.as_staff)
        self.assertEqual(response.status_code, 200, response.text)
        self.db.expire_all()
        return response.json(), mail

    def test_the_link_carries_the_token_in_the_fragment(self):
        self.submit()
        row, mail = self.send_over_http(True)
        self.assertEqual((row["status"], row["email_sent"]), ("sent", True))
        link = mail.await_args.kwargs["link"][1]
        self.assertIn("/mentor-invitation#token=", link)
        self.assertEqual(invitations.view_invitation(self.db, link.split("#token=")[1]).state, "open")

    def test_a_failed_mail_is_reported_and_waits_for_review_again(self):
        self.submit()
        row, _ = self.send_over_http(False)
        self.assertEqual((row["status"], row["email_sent"]), ("pending_review", False))

    def test_the_staff_routes_need_staff(self):
        self.assertEqual(self.client.get("/staffs/mentor-invitations").status_code, 401)
        self.assertEqual(self.client.get("/staffs/mentor-invitations", headers=self.as_staff).status_code, 200)

    def test_accepting_signs_a_new_mentor_in(self):
        token = self.invited()
        self.assertEqual(self.client.get(f"/public/mentor-invitations/accept?token={token}").status_code, 405)
        response = self.client.post("/public/mentor-invitations/accept", json={"token": token})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json(), {"accepted": True, "new_account": True})
        self.assertIn(settings.SESSION_COOKIE_NAME, response.cookies)
        self.assertEqual(self.db.query(UserSession).one().login_method, "invitation")
        audit = self.db.query(AuditLog).filter(AuditLog.action_code == "mentor_invitation.accept").one()
        self.assertNotIn(token, str(audit.details))

    def test_an_existing_mentor_needs_a_session_and_its_csrf_header(self):
        first = self.client.post("/public/mentor-invitations/accept", json={"token": self.invited()})
        self.assertEqual(first.status_code, 200, first.text)
        second = self.invited(2)
        refused = self.client.post("/public/mentor-invitations/accept", json={"token": second})
        self.assertEqual((refused.status_code, refused.json()["detail"]["code"]), (409, "otp_required"))

        csrf = self.client.cookies[settings.CSRF_COOKIE_NAME]
        done = self.client.post(
            "/public/mentor-invitations/accept", json={"token": second}, headers={"X-CSRF-Token": csrf})
        self.assertEqual(done.json(), {"accepted": True, "new_account": False})

    def test_another_origin_cannot_accept(self):
        token = self.invited()
        response = self.client.post(
            "/public/mentor-invitations/accept", json={"token": token}, headers={"Origin": "https://evil.example"})
        self.assertEqual(response.status_code, 403)
        self.assertEqual(self.db.query(MentorAssignment).count(), 0)


class MentorScopeTests(MentorTestCase):
    """A mentor sees their own assignments, not the company (R13)."""

    def setUp(self):
        super().setUp()
        accepted = self.accept(self.invited())
        self.mentor = {"sub": str(accepted.mentor_id), "role": "mentor"}
        self.mentor_user = self.db.get(User, accepted.user_id)
        self.student_user = self.student_users[1]
        self.student_user.phone = "0812345678"
        for number in (1, 2, 3):
            self.students[number].is_active = True
        self.db.commit()

    def seen(self):
        return [row.student_id for row in mentor_service.list_mentor_students(self.db, self.mentor)]

    def test_only_the_assigned_student_of_the_company(self):
        self.assertEqual(self.seen(), [1])
        self.assertTrue(phone_service.can_view_phone(self.db, self.mentor_user, "mentor", self.student_user))

    def test_nothing_once_the_assignment_ends(self):
        [listed] = invitations.list_invitations(self.db)
        invitations.end_assignment(self.db, self.staff, listed.assignment_id, "ย้ายแผนก")
        self.assertEqual(self.seen(), [])
        self.assertFalse(phone_service.can_view_phone(self.db, self.mentor_user, "mentor", self.student_user))


if __name__ == "__main__":
    unittest.main()
