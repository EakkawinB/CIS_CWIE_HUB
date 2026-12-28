"""Offline tests for Batch B2 mentor-scoped APIs.

The app is exercised with ``TestClient`` and an in-memory SQLite database, so
no PostgreSQL, Supabase, Redis or network connection is used. JSONB is
compiled as JSON for SQLite. The migration itself is tested separately on a
local PostgreSQL test database.
"""

import os
import unittest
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
from app.core.security import create_access_token  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.models.academic_year import AcademicYear  # noqa: E402
from app.models.application import StudentApplication  # noqa: E402
from app.models.audit_log import AuditLog  # noqa: E402
from app.models.company import Company  # noqa: E402
from app.models.internship import Internship  # noqa: E402
from app.models.mentor import Mentor  # noqa: E402
from app.models.mentor_assignment import MentorAssignment  # noqa: E402
from app.models.position import Position  # noqa: E402
from app.models.student import Student  # noqa: E402
from app.models.user import User  # noqa: E402
from app.routers import mentor as mentor_router  # noqa: E402
from app.routers import student as student_router  # noqa: E402


test_app = FastAPI()
test_app.include_router(mentor_router.router)
test_app.include_router(student_router.router)

CURRENT_YEAR_ID = UUID("c0000000-0000-4000-8000-000000000001")
OLD_YEAR_ID = UUID("c0000000-0000-4000-8000-000000000002")
MENTOR_A_ID = UUID("a0000000-0000-4000-8000-00000000000a")
MENTOR_B_ID = UUID("a0000000-0000-4000-8000-00000000000b")
COMPANY_A_ID = UUID("d0000000-0000-4000-8000-00000000000a")
COMPANY_B_ID = UUID("d0000000-0000-4000-8000-00000000000b")
POSITION_A_ID = UUID("e0000000-0000-4000-8000-00000000000a")
POSITION_B_ID = UUID("e0000000-0000-4000-8000-00000000000b")


class MentorScopeTests(unittest.TestCase):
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
        current = AcademicYear(
            year_id=CURRENT_YEAR_ID,
            year_be=2569,
            year_ce=2026,
            semester=1,
            is_current=True,
        )
        old = AcademicYear(
            year_id=OLD_YEAR_ID,
            year_be=2568,
            year_ce=2025,
            semester=1,
            is_current=False,
        )
        company_a = Company(
            company_id=COMPANY_A_ID,
            company_name="Company A",
            is_active=True,
        )
        company_b = Company(
            company_id=COMPANY_B_ID,
            company_name="Company B",
            is_active=True,
        )
        position_a = Position(
            position_id=POSITION_A_ID,
            company_id=COMPANY_A_ID,
            position_name="Position A",
            capacity=5,
            status="open",
        )
        position_b = Position(
            position_id=POSITION_B_ID,
            company_id=COMPANY_B_ID,
            position_name="Position B",
            capacity=5,
            status="open",
        )
        mentor_a_user = User(
            user_id=uuid4(),
            email="mentor-a@example.test",
            role="mentor",
            is_active=True,
        )
        mentor_b_user = User(
            user_id=uuid4(),
            email="mentor-b@example.test",
            role="mentor",
            is_active=True,
        )
        mentor_a = Mentor(
            mentor_id=MENTOR_A_ID,
            user_id=mentor_a_user.user_id,
            academic_year_id=CURRENT_YEAR_ID,
            first_name="Mentor",
            last_name="A",
            company_id=COMPANY_A_ID,
        )
        mentor_b = Mentor(
            mentor_id=MENTOR_B_ID,
            user_id=mentor_b_user.user_id,
            academic_year_id=CURRENT_YEAR_ID,
            first_name="Mentor",
            last_name="B",
            company_id=COMPANY_B_ID,
        )
        students = [
            Student(
                id=1,
                student_id="65010001",
                email="one@example.test",
                first_name="Student",
                last_name="One",
                academic_year_id=CURRENT_YEAR_ID,
                is_active=True,
            ),
            Student(
                id=2,
                student_id="65010002",
                email="two@example.test",
                first_name="Student",
                last_name="Two",
                academic_year_id=CURRENT_YEAR_ID,
                is_active=True,
            ),
            Student(
                id=3,
                student_id="65010003",
                email="three@example.test",
                first_name="Student",
                last_name="Three",
                academic_year_id=CURRENT_YEAR_ID,
                is_active=False,
            ),
            Student(
                id=4,
                student_id="65010004",
                email="four@example.test",
                first_name="Student",
                last_name="Four",
                academic_year_id=OLD_YEAR_ID,
                is_active=True,
            ),
            Student(
                id=5,
                student_id="65010005",
                email="five@example.test",
                first_name="Student",
                last_name="Five",
                academic_year_id=CURRENT_YEAR_ID,
                is_active=True,
            ),
        ]
        db.add_all(
            [
                current,
                old,
                company_a,
                company_b,
                position_a,
                position_b,
                mentor_a_user,
                mentor_b_user,
                mentor_a,
                mentor_b,
                *students,
            ]
        )
        db.flush()

        applications = []
        internships = []
        for student_id, position_id in (
            (1, POSITION_A_ID),
            (2, POSITION_B_ID),
            (3, POSITION_A_ID),
            (4, POSITION_A_ID),
        ):
            application = StudentApplication(
                application_id=uuid4(),
                student_id=student_id,
                position_id=position_id,
                status="confirmed",
            )
            db.add(application)
            db.flush()
            applications.append(application)
            internships.append(
                Internship(
                    internship_id=uuid4(),
                    application_id=application.application_id,
                    student_id=student_id,
                    position_id=position_id,
                    status="placed",
                )
            )
        db.add_all(internships)
        db.flush()
        # Mentor A looks after the Company A students, mentor B after student 2 (R13).
        db.add_all(
            MentorAssignment(
                assignment_id=uuid4(),
                internship_id=internship.internship_id,
                mentor_id=MENTOR_B_ID if internship.student_id == 2 else MENTOR_A_ID,
            )
            for internship in internships
        )
        db.commit()
        db.close()

    def _headers(self, role, subject):
        token = create_access_token(
            profile_id=str(subject),
            email=f"{role}@example.test",
            role=role,
        )
        return {"Authorization": f"Bearer {token}"}

    def _student_headers(self, code="65010001"):
        return self._headers("student", code)

    def _mentor_headers(self, mentor_id=MENTOR_A_ID):
        return self._headers("mentor", mentor_id)

    def _timesheet(self, code="65010001", start="2026-01-05", end="2026-01-11"):
        return {
            "week_start_date": start,
            "week_end_date": end,
            "total_hours": 40,
            "description": "Weekly work",
        }

    def _submit(self, code="65010001", start="2026-01-05", end="2026-01-11"):
        return self.client.post(
            "/students/me/timesheets",
            json=self._timesheet(code, start, end),
            headers=self._student_headers(code),
        )

    # ------------------------------------------------------------------
    # mentor students
    # ------------------------------------------------------------------
    def test_mentor_students_are_assignment_scoped_and_placed(self):
        response = self.client.get(
            "/mentors/me/students", headers=self._mentor_headers()
        )
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual([item["student_id"] for item in body], [1])
        self.assertEqual(body[0]["company_name"], "Company A")
        self.assertEqual(body[0]["position_name"], "Position A")

        other = self.client.get(
            "/mentors/me/students",
            headers=self._mentor_headers(MENTOR_B_ID),
        )
        self.assertEqual(other.status_code, 200, other.text)
        self.assertEqual(
            [item["student_id"] for item in other.json()], [2]
        )

    def test_mentor_students_requires_mentor_permission(self):
        for role, subject in (
            ("student", "65010001"),
            ("advisor", uuid4()),
            ("staff", uuid4()),
            ("admin", uuid4()),
        ):
            with self.subTest(role=role):
                response = self.client.get(
                    "/mentors/me/students",
                    headers=self._headers(role, subject),
                )
                self.assertEqual(response.status_code, 403, response.text)

    # ------------------------------------------------------------------
    # student timesheet submission
    # ------------------------------------------------------------------
    def test_student_can_submit_and_list_own_timesheet(self):
        created = self._submit()
        self.assertEqual(created.status_code, 201, created.text)
        body = created.json()
        self.assertEqual(body["student_id"], 1)
        self.assertEqual(body["company_name"], "Company A")
        self.assertEqual(body["position_name"], "Position A")
        self.assertEqual(body["status"], "pending")
        self.assertIsNone(body["reviewed_by"])

        listing = self.client.get(
            "/students/me/timesheets", headers=self._student_headers()
        )
        self.assertEqual(listing.status_code, 200, listing.text)
        self.assertEqual(len(listing.json()), 1)
        self.assertEqual(listing.json()[0]["timesheet_id"], body["timesheet_id"])

    def test_timesheet_duplicate_and_overlap_are_409(self):
        first = self._submit()
        self.assertEqual(first.status_code, 201, first.text)

        duplicate = self._submit()
        self.assertEqual(duplicate.status_code, 409, duplicate.text)
        self.assertIn("overlaps", duplicate.json()["detail"])

        overlap = self._submit(start="2026-01-08", end="2026-01-14")
        self.assertEqual(overlap.status_code, 409, overlap.text)

    def test_rejected_timesheet_can_be_resubmitted_for_same_week(self):
        """B4: a rejected week is editable by resubmitting."""
        from app.models.timesheet import Timesheet

        first = self._submit()
        self.assertEqual(first.status_code, 201, first.text)
        db = self.SessionLocal()
        row = db.query(Timesheet).one()
        row.status = "rejected"
        row.review_note = "fix hours"
        db.commit()
        db.close()

        again = self._submit()
        self.assertEqual(again.status_code, 201, again.text)
        self.assertEqual(again.json()["status"], "pending")

        db = self.SessionLocal()
        self.assertEqual(db.query(Timesheet).count(), 1)
        self.assertEqual(db.query(Timesheet).one().status, "pending")
        db.close()

        dup = self._submit()
        self.assertEqual(dup.status_code, 409, dup.text)

    def test_timesheet_validation_is_422(self):
        for payload in (
            {
                "week_start_date": "2026-01-11",
                "week_end_date": "2026-01-05",
                "total_hours": 40,
            },
            {
                "week_start_date": "2026-01-05",
                "week_end_date": "2026-01-11",
                "total_hours": 0,
            },
            {
                "week_start_date": "2026-01-05",
                "week_end_date": "2026-01-11",
                "total_hours": 169,
            },
        ):
            with self.subTest(payload=payload):
                response = self.client.post(
                    "/students/me/timesheets",
                    json=payload,
                    headers=self._student_headers(),
                )
                self.assertEqual(response.status_code, 422, response.text)

    def test_student_without_placed_internship_cannot_submit(self):
        response = self._submit("65010005")
        self.assertEqual(response.status_code, 409, response.text)
        self.assertEqual(response.json()["detail"], "No active internship for this student")

    def test_timesheet_submit_is_student_only(self):
        for role, subject in (
            ("mentor", MENTOR_A_ID),
            ("advisor", uuid4()),
            ("staff", uuid4()),
            ("admin", uuid4()),
        ):
            with self.subTest(role=role):
                response = self.client.post(
                    "/students/me/timesheets",
                    json=self._timesheet(),
                    headers=self._headers(role, subject),
                )
                self.assertEqual(response.status_code, 403, response.text)

    # ------------------------------------------------------------------
    # mentor timesheet review
    # ------------------------------------------------------------------
    def test_mentor_timesheets_are_assignment_scoped_and_filterable(self):
        first = self._submit()
        self.assertEqual(first.status_code, 201, first.text)
        second = self._submit("65010002")
        self.assertEqual(second.status_code, 201, second.text)

        mentor_a = self.client.get(
            "/mentors/me/timesheets", headers=self._mentor_headers()
        )
        self.assertEqual(mentor_a.status_code, 200, mentor_a.text)
        self.assertEqual(
            [row["student_id"] for row in mentor_a.json()], [1]
        )

        mentor_b = self.client.get(
            "/mentors/me/timesheets",
            headers=self._mentor_headers(MENTOR_B_ID),
        )
        self.assertEqual(mentor_b.status_code, 200, mentor_b.text)
        self.assertEqual(
            [row["student_id"] for row in mentor_b.json()], [2]
        )

        approved = self.client.patch(
            f"/mentors/me/timesheets/{first.json()['timesheet_id']}",
            json={"status": "approved", "review_note": "Good"},
            headers=self._mentor_headers(),
        )
        self.assertEqual(approved.status_code, 200, approved.text)

        pending = self.client.get(
            "/mentors/me/timesheets?status=pending",
            headers=self._mentor_headers(),
        )
        self.assertEqual(pending.status_code, 200, pending.text)
        self.assertEqual(pending.json(), [])

        approved_filter = self.client.get(
            "/mentors/me/timesheets?status=approved",
            headers=self._mentor_headers(),
        )
        self.assertEqual(approved_filter.status_code, 200, approved_filter.text)
        self.assertEqual(len(approved_filter.json()), 1)

    def test_mentor_review_approve_reject_and_idor(self):
        first = self._submit()
        timesheet_id = first.json()["timesheet_id"]

        other_mentor = self.client.patch(
            f"/mentors/me/timesheets/{timesheet_id}",
            json={"status": "approved"},
            headers=self._mentor_headers(MENTOR_B_ID),
        )
        self.assertEqual(other_mentor.status_code, 403, other_mentor.text)
        self.assertEqual(
            other_mentor.json()["detail"], "Not your assigned student"
        )

        approved = self.client.patch(
            f"/mentors/me/timesheets/{timesheet_id}",
            json={"status": "approved", "review_note": "Good"},
            headers=self._mentor_headers(),
        )
        self.assertEqual(approved.status_code, 200, approved.text)
        self.assertEqual(approved.json()["status"], "approved")
        self.assertEqual(approved.json()["reviewed_by"], str(MENTOR_A_ID))
        self.assertIsNotNone(approved.json()["reviewed_at"])

        again = self.client.patch(
            f"/mentors/me/timesheets/{timesheet_id}",
            json={"status": "rejected", "review_note": "late"},
            headers=self._mentor_headers(),
        )
        self.assertEqual(again.status_code, 409, again.text)
        self.assertEqual(
            again.json()["detail"], "Timesheet has already been reviewed"
        )

        second = self._submit(start="2026-01-12", end="2026-01-18")
        rejected = self.client.patch(
            f"/mentors/me/timesheets/{second.json()['timesheet_id']}",
            json={"status": "rejected", "review_note": "Missing details"},
            headers=self._mentor_headers(),
        )
        self.assertEqual(rejected.status_code, 200, rejected.text)
        self.assertEqual(rejected.json()["status"], "rejected")
        self.assertEqual(rejected.json()["review_note"], "Missing details")

        missing = self.client.patch(
            f"/mentors/me/timesheets/{uuid4()}",
            json={"status": "approved"},
            headers=self._mentor_headers(),
        )
        self.assertEqual(missing.status_code, 404, missing.text)

        invalid = self.client.patch(
            f"/mentors/me/timesheets/{second.json()['timesheet_id']}",
            json={"status": "pending"},
            headers=self._mentor_headers(),
        )
        self.assertEqual(invalid.status_code, 422, invalid.text)

    def test_student_cannot_use_mentor_timesheet_endpoints(self):
        first = self._submit()
        timesheet_id = first.json()["timesheet_id"]
        headers = self._student_headers()

        listing = self.client.get("/mentors/me/timesheets", headers=headers)
        self.assertEqual(listing.status_code, 403, listing.text)

        review = self.client.patch(
            f"/mentors/me/timesheets/{timesheet_id}",
            json={"status": "approved"},
            headers=headers,
        )
        self.assertEqual(review.status_code, 403, review.text)

    # ------------------------------------------------------------------
    # evaluations
    # ------------------------------------------------------------------
    def _evaluation_payload(self, student_id=1, period="midterm"):
        return {
            "student_id": student_id,
            "period": period,
            "criteria_scores": {"quality": 80, "discipline": 90},
            "total_score": 85,
            "comments": "Good work",
        }

    def test_mentor_evaluations_create_list_and_duplicate(self):
        created = self.client.post(
            "/mentors/me/evaluations",
            json=self._evaluation_payload(),
            headers=self._mentor_headers(),
        )
        self.assertEqual(created.status_code, 201, created.text)
        body = created.json()
        self.assertEqual(body["student_id"], 1)
        self.assertEqual(body["mentor_id"], str(MENTOR_A_ID))
        self.assertEqual(body["company_name"], "Company A")
        self.assertEqual(body["period"], "midterm")
        self.assertEqual(body["criteria_scores"]["quality"], 80)

        duplicate = self.client.post(
            "/mentors/me/evaluations",
            json=self._evaluation_payload(),
            headers=self._mentor_headers(),
        )
        self.assertEqual(duplicate.status_code, 409, duplicate.text)

        listing = self.client.get(
            "/mentors/me/evaluations", headers=self._mentor_headers()
        )
        self.assertEqual(listing.status_code, 200, listing.text)
        self.assertEqual(len(listing.json()), 1)

        other = self.client.get(
            "/mentors/me/evaluations",
            headers=self._mentor_headers(MENTOR_B_ID),
        )
        self.assertEqual(other.status_code, 200, other.text)
        self.assertEqual(other.json(), [])

    def test_mentor_evaluation_is_assignment_scoped(self):
        other_company = self.client.post(
            "/mentors/me/evaluations",
            json=self._evaluation_payload(student_id=2),
            headers=self._mentor_headers(),
        )
        self.assertEqual(other_company.status_code, 403, other_company.text)
        self.assertEqual(
            other_company.json()["detail"],
            "Not your assigned student",
        )

        inactive = self.client.post(
            "/mentors/me/evaluations",
            json=self._evaluation_payload(student_id=3),
            headers=self._mentor_headers(),
        )
        self.assertEqual(inactive.status_code, 403, inactive.text)

        old_year = self.client.post(
            "/mentors/me/evaluations",
            json=self._evaluation_payload(student_id=4),
            headers=self._mentor_headers(),
        )
        self.assertEqual(old_year.status_code, 403, old_year.text)

        missing = self.client.post(
            "/mentors/me/evaluations",
            json=self._evaluation_payload(student_id=999),
            headers=self._mentor_headers(),
        )
        self.assertEqual(missing.status_code, 404, missing.text)

    def test_evaluation_validation_is_422(self):
        for payload in (
            {
                "student_id": 1,
                "period": "midterm",
                "criteria_scores": {},
                "total_score": 80,
            },
            {
                "student_id": 1,
                "period": "midterm",
                "criteria_scores": {"quality": 101},
                "total_score": 80,
            },
            {
                "student_id": 1,
                "period": "midterm",
                "criteria_scores": {"quality": 80},
                "total_score": 101,
            },
            {
                "student_id": 1,
                "period": "",
                "criteria_scores": {"quality": 80},
                "total_score": 80,
            },
        ):
            with self.subTest(payload=payload):
                response = self.client.post(
                    "/mentors/me/evaluations",
                    json=payload,
                    headers=self._mentor_headers(),
                )
                self.assertEqual(response.status_code, 422, response.text)

    def test_review_and_evaluation_write_audit_logs(self):
        submitted = self._submit()
        reviewed = self.client.patch(
            f"/mentors/me/timesheets/{submitted.json()['timesheet_id']}",
            json={"status": "approved", "review_note": "ok"},
            headers=self._mentor_headers(),
        )
        self.assertEqual(reviewed.status_code, 200, reviewed.text)

        created = self.client.post(
            "/mentors/me/evaluations",
            json=self._evaluation_payload(period="final"),
            headers=self._mentor_headers(),
        )
        self.assertEqual(created.status_code, 201, created.text)

        db = self.SessionLocal()
        review_logs = (
            db.query(AuditLog)
            .filter(AuditLog.action_code == "timesheet.review")
            .all()
        )
        evaluation_logs = (
            db.query(AuditLog)
            .filter(AuditLog.action_code == "evaluation.submit")
            .all()
        )
        self.assertEqual(len(review_logs), 1)
        self.assertEqual(len(evaluation_logs), 1)
        self.assertEqual(review_logs[0].actor_role, "mentor")
        self.assertNotIn("otp", review_logs[0].details or {})
        self.assertNotIn("otp", evaluation_logs[0].details or {})
        db.close()

    def test_student_cannot_use_mentor_evaluation_endpoints(self):
        headers = self._student_headers()
        listing = self.client.get("/mentors/me/evaluations", headers=headers)
        self.assertEqual(listing.status_code, 403, listing.text)

        created = self.client.post(
            "/mentors/me/evaluations",
            json=self._evaluation_payload(),
            headers=headers,
        )
        self.assertEqual(created.status_code, 403, created.text)


if __name__ == "__main__":
    unittest.main()
