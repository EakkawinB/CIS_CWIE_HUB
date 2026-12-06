"""End-to-end tests for application decisions (accept/reject) and capacity.

The suite is offline: the FastAPI app is exercised with ``TestClient`` and
``get_db`` is overridden with an in-memory SQLite database, so no PostgreSQL,
Supabase, Redis or network connection is used. The app lifespan is not run.

Covered:
  * adviser (and legacy ``teacher``) may accept/reject, staff still may;
  * student / mentor / admin are forbidden (403);
  * position capacity is enforced on accept (409);
  * ApplicationResponse carries company_name / position_name.
"""

import os
import unittest
from datetime import datetime, timezone
from uuid import UUID, uuid4

os.environ["PYTHONDONTWRITEBYTECODE"] = "1"

import app.database as database_module

# Older offline test modules may already have replaced ``app.database`` with a
# stub that only exposes ``Base``. The routers still need the ``get_db`` symbol
# at import time, so provide a placeholder that the test always overrides.
if not hasattr(database_module, "get_db"):
    def get_db():
        raise RuntimeError("tests must override get_db")

    database_module.get_db = get_db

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


from app import models  # noqa: E402,F401  (registers every table on Base)
from app.core.security import create_access_token  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.models.advisor import Advisor  # noqa: E402
from app.models.advisor_assignment import AdvisorStudentAssignment  # noqa: E402
from app.models.application import StudentApplication  # noqa: E402
from app.models.audit_log import AuditLog  # noqa: E402
from app.models.company import Company  # noqa: E402
from app.models.internship import Internship  # noqa: E402
from app.models.position import Position  # noqa: E402
from app.models.staff import Staff  # noqa: E402
from app.models.student import Student  # noqa: E402
from app.models.user import User  # noqa: E402
from app.routers import advisor as advisor_router  # noqa: E402
from app.routers import application as application_router  # noqa: E402
from app.routers import staff_application as staff_application_router  # noqa: E402

# Only the routers under test: no lifespan, so no Redis/PostgreSQL connection.
test_app = FastAPI()
test_app.include_router(application_router.router)
test_app.include_router(staff_application_router.router)
test_app.include_router(advisor_router.router)

ACADEMIC_YEAR_ID = UUID("c0000000-0000-4000-8000-000000000003")
ADVISOR_ID = UUID("a0000000-0000-4000-8000-000000000001")
OTHER_ADVISOR_ID = UUID("a0000000-0000-4000-8000-000000000009")
STAFF_ID = UUID("b0000000-0000-4000-8000-000000000002")
COMPANY_NAME = "ABC Technology Co., Ltd."
POSITION_NAME = "Software Developer Intern"

STUDENT_HAS_ACADEMIC_YEAR = "academic_year_id" in Student.__table__.columns
ACADEMIC_YEAR_TABLE = Base.metadata.tables.get("academic_years")
ACADEMIC_YEAR_ENABLED = (
    STUDENT_HAS_ACADEMIC_YEAR and ACADEMIC_YEAR_TABLE is not None
)
STUDENT_YEAR_KWARGS = (
    {"academic_year_id": ACADEMIC_YEAR_ID}
    if STUDENT_HAS_ACADEMIC_YEAR
    else {}
)


class ApplicationDecisionFlowTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )

        # PostgreSQL provides gen_random_uuid(); SQLite needs it for inserts
        # that rely on the column's server_default (POST /applications).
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

    # ------------------------------------------------------------------
    # helpers
    # ------------------------------------------------------------------
    def _seed(self, capacity=2):
        db = self.SessionLocal()
        advisor_user = User(
            user_id=uuid4(), email="advisor@example.test", role="advisor"
        )
        staff_user = User(user_id=uuid4(), email="staff@example.test", role="staff")
        company = Company(company_id=uuid4(), company_name=COMPANY_NAME)
        position = Position(
            position_id=uuid4(),
            company_id=company.company_id,
            position_name=POSITION_NAME,
            capacity=capacity,
            status="open",
        )
        advisor = Advisor(
            advisor_id=ADVISOR_ID,
            user_id=advisor_user.user_id,
            first_name="Test",
            last_name="Adviser",
        )
        staff = Staff(
            staff_id=STAFF_ID,
            user_id=staff_user.user_id,
            first_name="Test",
            last_name="Staff",
        )
        # Student rows are year-scoped in the user's tree; the committed
        # schema has no year column, so insert the year row only when the
        # model/table actually exist (no import of the uncommitted module).
        if ACADEMIC_YEAR_ENABLED:
            db.execute(
                ACADEMIC_YEAR_TABLE.insert().values(
                    year_id=ACADEMIC_YEAR_ID,
                    year_be=2569,
                    year_ce=2026,
                    semester=1,
                    is_current=True,
                )
            )
        student_one = Student(
            id=1,
            student_id="65010001",
            email="student1@example.test",
            first_name="Test",
            last_name="Student",
            **STUDENT_YEAR_KWARGS,
        )
        student_two = Student(
            id=2,
            student_id="65010002",
            email="student2@example.test",
            first_name="Second",
            last_name="Student",
            **STUDENT_YEAR_KWARGS,
        )
        db.add_all(
            [
                advisor_user,
                staff_user,
                company,
                position,
                advisor,
                staff,
                student_one,
                student_two,
            ]
        )
        db.commit()
        ids = {
            "position_id": position.position_id,
            "company_id": company.company_id,
            "company_name": company.company_name,
        }
        db.close()
        return ids

    def _assign(self, student_id, advisor_id=ADVISOR_ID):
        db = self.SessionLocal()
        db.add(
            AdvisorStudentAssignment(
                assignment_id=uuid4(),
                student_id=student_id,
                advisor_id=advisor_id,
            )
        )
        db.commit()
        db.close()

    def _add_application(self, student_id, position_id, status="applied"):
        db = self.SessionLocal()
        application_id = uuid4()
        db.add(
            StudentApplication(
                application_id=application_id,
                student_id=student_id,
                position_id=position_id,
                status=status,
            )
        )
        db.commit()
        db.close()
        return application_id

    def _add_closed_internship(self, student_id, position_id):
        db = self.SessionLocal()
        application_id = uuid4()
        db.add(
            StudentApplication(
                application_id=application_id,
                student_id=student_id,
                position_id=position_id,
                status="accepted",
            )
        )
        db.flush()
        db.add(
            Internship(
                internship_id=uuid4(),
                application_id=application_id,
                student_id=student_id,
                position_id=position_id,
                status="closed",
                placed_at=datetime.now(timezone.utc),
            )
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

    def _accept(self, application_id, role, subject):
        return self.client.post(
            f"/staffs/applications/{application_id}/accept",
            headers=self._headers(role, subject),
        )

    def _reject(self, application_id, role, subject):
        return self.client.patch(
            f"/staffs/applications/{application_id}/reject",
            json={"rejection_reason": "Not eligible"},
            headers=self._headers(role, subject),
        )

    # ------------------------------------------------------------------
    # B1: adviser decision
    # ------------------------------------------------------------------
    def test_adviser_can_accept_and_reject(self):
        ids = self._seed(capacity=2)
        self._assign(1)
        self._assign(2)
        first = self._add_application(1, ids["position_id"])
        second = self._add_application(2, ids["position_id"])

        accepted = self._accept(first, "advisor", ADVISOR_ID)
        self.assertEqual(accepted.status_code, 200, accepted.text)
        body = accepted.json()
        self.assertEqual(body["status"], "placed")
        self.assertEqual(body["student_id"], 1)
        self.assertEqual(body["position_id"], str(ids["position_id"]))

        rejected = self._reject(second, "advisor", ADVISOR_ID)
        self.assertEqual(rejected.status_code, 200, rejected.text)
        self.assertEqual(rejected.json()["status"], "rejected")
        self.assertEqual(rejected.json()["rejection_reason"], "Not eligible")

        db = self.SessionLocal()
        first_row = db.get(StudentApplication, first)
        second_row = db.get(StudentApplication, second)
        self.assertEqual(first_row.status, "accepted")
        self.assertIsNotNone(first_row.outcome_recorded_at)
        self.assertEqual(first_row.outcome_recorded_by_role, "advisor")
        self.assertEqual(first_row.outcome_recorded_by_advisor_id, ADVISOR_ID)
        self.assertIsNone(first_row.outcome_recorded_by)
        self.assertEqual(second_row.status, "rejected")
        self.assertIsNotNone(second_row.outcome_recorded_at)
        self.assertEqual(second_row.outcome_recorded_by_role, "advisor")
        self.assertEqual(second_row.outcome_recorded_by_advisor_id, ADVISOR_ID)
        self.assertIsNone(second_row.outcome_recorded_by)
        db.close()

    def test_legacy_teacher_alias_can_accept(self):
        ids = self._seed(capacity=1)
        self._assign(1)
        application_id = self._add_application(1, ids["position_id"])

        response = self._accept(application_id, "teacher", ADVISOR_ID)

        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["status"], "placed")

    def test_staff_can_accept_and_actor_is_recorded(self):
        ids = self._seed(capacity=1)
        application_id = self._add_application(1, ids["position_id"])

        response = self._accept(application_id, "staff", STAFF_ID)

        self.assertEqual(response.status_code, 200, response.text)
        db = self.SessionLocal()
        row = db.get(StudentApplication, application_id)
        self.assertEqual(row.status, "accepted")
        self.assertEqual(row.outcome_recorded_by, STAFF_ID)
        self.assertEqual(row.outcome_recorded_by_role, "staff")
        self.assertIsNone(row.outcome_recorded_by_advisor_id)
        self.assertIsNotNone(row.outcome_recorded_at)
        student = db.get(Student, 1)
        self.assertEqual(student.company_id, ids["company_id"])
        db.close()

    def test_adviser_without_assignment_gets_403(self):
        ids = self._seed(capacity=2)
        application_id = self._add_application(1, ids["position_id"])

        accepted = self._accept(application_id, "advisor", ADVISOR_ID)
        self.assertEqual(accepted.status_code, 403, accepted.text)
        self.assertEqual(accepted.json()["detail"], "Not your assigned student")

        rejected = self._reject(application_id, "advisor", ADVISOR_ID)
        self.assertEqual(rejected.status_code, 403, rejected.text)

        db = self.SessionLocal()
        row = db.get(StudentApplication, application_id)
        self.assertEqual(row.status, "applied")
        self.assertIsNone(row.outcome_recorded_by_role)
        db.close()

    def test_advisor_queue_lists_only_assigned_placed_applications(self):
        ids = self._seed(capacity=2)
        self._assign(1)
        self._assign(2)
        visible = self._add_application(
            1, ids["position_id"], status="accepted"
        )
        db = self.SessionLocal()
        db.add(
            Internship(
                internship_id=uuid4(),
                application_id=visible,
                student_id=1,
                position_id=ids["position_id"],
                status="placed",
            )
        )
        db.commit()
        db.close()
        self._add_application(
            2,
            ids["position_id"],
            status="rejected",
        )

        response = self.client.get(
            "/advisors/applications",
            headers=self._headers("advisor", ADVISOR_ID),
        )

        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual(len(body), 1)
        self.assertEqual(body[0]["application_id"], str(visible))
        self.assertEqual(body[0]["student_code"], "65010001")
        self.assertEqual(body[0]["student_name"], "Test Student")
        self.assertEqual(body[0]["company_name"], COMPANY_NAME)
        self.assertEqual(body[0]["position_name"], POSITION_NAME)
        self.assertEqual(body[0]["status"], "accepted")

    def test_advisor_queue_is_scoped_to_own_students(self):
        ids = self._seed(capacity=2)
        self._assign(1)
        application_id = self._add_application(
            1, ids["position_id"], status="accepted"
        )
        db = self.SessionLocal()
        db.add(
            Internship(
                internship_id=uuid4(),
                application_id=application_id,
                student_id=1,
                position_id=ids["position_id"],
                status="placed",
            )
        )
        other_user = User(
            user_id=uuid4(),
            email="advisor-two@example.test",
            role="advisor",
        )
        db.add(other_user)
        db.flush()
        db.add(
            Advisor(
                advisor_id=OTHER_ADVISOR_ID,
                user_id=other_user.user_id,
                first_name="Other",
                last_name="Advisor",
            )
        )
        db.commit()
        db.close()

        response = self.client.get(
            "/advisors/applications",
            headers=self._headers("advisor", OTHER_ADVISOR_ID),
        )

        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json(), [])

    def test_student_mentor_and_admin_cannot_decide(self):
        ids = self._seed(capacity=2)
        application_id = self._add_application(1, ids["position_id"])

        for role, subject in (
            ("student", "65010001"),
            ("mentor", uuid4()),
            ("admin", uuid4()),
        ):
            with self.subTest(role=role):
                response = self._accept(application_id, role, subject)
                self.assertEqual(response.status_code, 403, response.text)
                rejected = self._reject(application_id, role, subject)
                self.assertEqual(rejected.status_code, 403, rejected.text)

        db = self.SessionLocal()
        row = db.get(StudentApplication, application_id)
        self.assertEqual(row.status, "applied")
        self.assertEqual(db.query(Internship).count(), 0)
        db.close()

    # ------------------------------------------------------------------
    # B2: capacity
    # ------------------------------------------------------------------
    def test_accept_reject_write_audit_logs(self):
        ids = self._seed(capacity=2)
        accept_id = self._add_application(1, ids["position_id"])
        reject_id = self._add_application(2, ids["position_id"])

        accepted = self._accept(accept_id, "staff", STAFF_ID)
        self.assertEqual(accepted.status_code, 200, accepted.text)
        rejected = self._reject(reject_id, "staff", STAFF_ID)
        self.assertEqual(rejected.status_code, 200, rejected.text)

        db = self.SessionLocal()
        accept_logs = (
            db.query(AuditLog)
            .filter(AuditLog.action_code == "application.accept")
            .all()
        )
        reject_logs = (
            db.query(AuditLog)
            .filter(AuditLog.action_code == "application.reject")
            .all()
        )
        self.assertEqual(len(accept_logs), 1)
        self.assertEqual(len(reject_logs), 1)
        self.assertEqual(accept_logs[0].target_id, str(accept_id))
        self.assertEqual(reject_logs[0].target_id, str(reject_id))
        self.assertIsNotNone(accept_logs[0].actor_user_id)
        self.assertNotIn("otp", accept_logs[0].details or {})
        db.close()

    def test_accept_closed_position_returns_409(self):
        ids = self._seed(capacity=2)
        application_id = self._add_application(1, ids["position_id"])

        db = self.SessionLocal()
        position = db.get(Position, ids["position_id"])
        position.status = "closed"
        db.commit()
        db.close()

        response = self._accept(application_id, "staff", STAFF_ID)
        self.assertEqual(response.status_code, 409, response.text)
        self.assertEqual(response.json()["detail"], "Position is not open")

        db = self.SessionLocal()
        self.assertEqual(db.get(StudentApplication, application_id).status, "applied")
        self.assertEqual(
            db.query(Internship)
            .filter(Internship.student_id == 1)
            .count(),
            0,
        )
        db.close()

    def test_capacity_one_rejects_the_second_accept(self):
        ids = self._seed(capacity=1)
        first = self._add_application(1, ids["position_id"])
        second = self._add_application(2, ids["position_id"])

        first_response = self._accept(first, "staff", STAFF_ID)
        self.assertEqual(first_response.status_code, 200, first_response.text)

        second_response = self._accept(second, "staff", STAFF_ID)
        self.assertEqual(second_response.status_code, 409, second_response.text)
        self.assertEqual(second_response.json()["detail"], "Position capacity is full")

        db = self.SessionLocal()
        self.assertEqual(db.get(StudentApplication, second).status, "applied")
        self.assertEqual(db.query(Internship).count(), 1)
        db.close()

    def test_closed_internship_does_not_consume_capacity(self):
        ids = self._seed(capacity=1)
        self._add_closed_internship(1, ids["position_id"])
        application_id = self._add_application(2, ids["position_id"])

        response = self._accept(application_id, "staff", STAFF_ID)

        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["status"], "placed")

    def test_accept_is_not_limited_when_capacity_is_null(self):
        ids = self._seed(capacity=None)
        application_id = self._add_application(1, ids["position_id"])

        response = self._accept(application_id, "staff", STAFF_ID)

        self.assertEqual(response.status_code, 200, response.text)

    # ------------------------------------------------------------------
    # B3: display names in ApplicationResponse
    # ------------------------------------------------------------------
    def test_duplicate_active_application_returns_409(self):
        ids = self._seed(capacity=2)
        headers = self._headers("student", "65010001")

        first = self.client.post(
            "/applications",
            json={"position_id": str(ids["position_id"])},
            headers=headers,
        )
        self.assertEqual(first.status_code, 201, first.text)

        second = self.client.post(
            "/applications",
            json={"position_id": str(ids["position_id"])},
            headers=headers,
        )
        self.assertEqual(second.status_code, 409, second.text)
        self.assertEqual(
            second.json()["detail"],
            "Student already has an active application",
        )

        db = self.SessionLocal()
        self.assertEqual(
            db.query(StudentApplication)
            .filter(StudentApplication.student_id == 1)
            .count(),
            1,
        )
        db.close()

    def test_create_application_with_existing_internship_returns_409(self):
        ids = self._seed(capacity=2)
        self._add_closed_internship(1, ids["position_id"])

        response = self.client.post(
            "/applications",
            json={"position_id": str(ids["position_id"])},
            headers=self._headers("student", "65010001"),
        )
        self.assertEqual(response.status_code, 409, response.text)
        self.assertEqual(
            response.json()["detail"],
            "Student already has an internship",
        )

    def test_matching_after_accept_returns_placement_and_history(self):
        ids = self._seed(capacity=2)
        application_id = self._add_application(1, ids["position_id"])

        accepted = self._accept(application_id, "staff", STAFF_ID)
        self.assertEqual(accepted.status_code, 200, accepted.text)

        matching = self.client.get(
            "/matching/me",
            headers=self._headers("student", "65010001"),
        )
        self.assertEqual(matching.status_code, 200, matching.text)
        body = matching.json()
        self.assertIsNone(body["active_application"])
        self.assertIsNotNone(body["internship"])
        self.assertEqual(body["internship"]["status"], "placed")
        self.assertEqual(body["application_history"][0]["status"], "accepted")

    def test_application_response_contains_company_and_position_names(self):
        ids = self._seed(capacity=2)

        created = self.client.post(
            "/applications",
            json={"position_id": str(ids["position_id"])},
            headers=self._headers("student", "65010001"),
        )
        self.assertEqual(created.status_code, 201, created.text)
        body = created.json()
        self.assertEqual(body["company_name"], COMPANY_NAME)
        self.assertEqual(body["position_name"], POSITION_NAME)

        matching = self.client.get(
            "/matching/me",
            headers=self._headers("student", "65010001"),
        )
        self.assertEqual(matching.status_code, 200, matching.text)
        matching_body = matching.json()
        self.assertEqual(
            matching_body["active_application"]["company_name"], COMPANY_NAME
        )
        self.assertEqual(
            matching_body["active_application"]["position_name"], POSITION_NAME
        )
        self.assertEqual(
            matching_body["application_history"][0]["company_name"], COMPANY_NAME
        )
        self.assertEqual(
            matching_body["application_history"][0]["position_name"],
            POSITION_NAME,
        )


if __name__ == "__main__":
    unittest.main()
