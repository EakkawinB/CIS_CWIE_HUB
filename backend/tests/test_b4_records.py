"""Offline tests for Batch B4 weekly diaries, visits, and examinations."""

import os
import unittest
from pathlib import Path
from datetime import datetime, timezone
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
from app.routers import coop_visit, examination, weekly_diary  # noqa: E402


test_app = FastAPI()
test_app.include_router(weekly_diary.router)
test_app.include_router(coop_visit.router)
test_app.include_router(examination.router)

CURRENT_YEAR_ID = UUID("c0000000-0000-4000-8000-000000000004")
OLD_YEAR_ID = UUID("c0000000-0000-4000-8000-000000000005")
ADVISOR_A_ID = UUID("a0000000-0000-4000-8000-0000000000b1")
ADVISOR_B_ID = UUID("a0000000-0000-4000-8000-0000000000b2")
STAFF_ID = UUID("b0000000-0000-4000-8000-0000000000b1")
COMPANY_A_ID = UUID("d0000000-0000-4000-8000-0000000000b1")
COMPANY_B_ID = UUID("d0000000-0000-4000-8000-0000000000b2")
POSITION_A_ID = UUID("e0000000-0000-4000-8000-0000000000b1")
POSITION_B_ID = UUID("e0000000-0000-4000-8000-0000000000b2")


class B4RecordsTests(unittest.TestCase):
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
            company_name="B4 Company A",
            is_active=True,
        )
        company_b = Company(
            company_id=COMPANY_B_ID,
            company_name="B4 Company B",
            is_active=True,
        )
        position_a = Position(
            position_id=POSITION_A_ID,
            company_id=COMPANY_A_ID,
            position_name="B4 Position A",
            capacity=5,
            status="open",
        )
        position_b = Position(
            position_id=POSITION_B_ID,
            company_id=COMPANY_B_ID,
            position_name="B4 Position B",
            capacity=5,
            status="open",
        )
        advisor_a_user = User(
            user_id=uuid4(),
            email="advisor-a-b4@example.test",
            role="advisor",
            is_active=True,
        )
        advisor_b_user = User(
            user_id=uuid4(),
            email="advisor-b-b4@example.test",
            role="advisor",
            is_active=True,
        )
        staff_user = User(
            user_id=uuid4(),
            email="staff-b4@example.test",
            role="staff",
            is_active=True,
        )
        advisor_a = Advisor(
            advisor_id=ADVISOR_A_ID,
            user_id=advisor_a_user.user_id,
            first_name="Advisor",
            last_name="A",
        )
        advisor_b = Advisor(
            advisor_id=ADVISOR_B_ID,
            user_id=advisor_b_user.user_id,
            first_name="Advisor",
            last_name="B",
        )
        staff = Staff(
            staff_id=STAFF_ID,
            user_id=staff_user.user_id,
            first_name="Staff",
            last_name="B4",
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
            Student(
                id=6,
                student_id="65010006",
                email="six@example.test",
                first_name="Student",
                last_name="Six",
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
                advisor_a_user,
                advisor_b_user,
                staff_user,
                advisor_a,
                advisor_b,
                staff,
                *students,
            ]
        )
        db.flush()

        def placed_internship(student_id, position_id, status="placed"):
            application = StudentApplication(
                application_id=uuid4(),
                student_id=student_id,
                position_id=position_id,
                status="confirmed",
            )
            db.add(application)
            db.flush()
            internship = Internship(
                internship_id=uuid4(),
                application_id=application.application_id,
                student_id=student_id,
                position_id=position_id,
                status=status,
                **({"closed_at": datetime.now(timezone.utc), "closed_by_staff_id": uuid4()} if status == "closed" else {}),
            )
            db.add(internship)
            db.flush()
            return internship

        int_one = placed_internship(1, POSITION_A_ID)
        int_two = placed_internship(2, POSITION_B_ID)
        placed_internship(3, POSITION_A_ID)
        placed_internship(4, POSITION_A_ID)
        int_closed = placed_internship(6, POSITION_A_ID, "closed")
        for student_id, advisor_id in (
            (1, ADVISOR_A_ID),
            (2, ADVISOR_B_ID),
            (3, ADVISOR_A_ID),
            (4, ADVISOR_A_ID),
            (6, ADVISOR_A_ID),
        ):
            db.add(
                AdvisorStudentAssignment(
                    assignment_id=uuid4(),
                    student_id=student_id,
                    advisor_id=advisor_id,
                    assigned_by_staff_id=STAFF_ID,
                )
            )
        db.commit()
        self.internships = {
            "one": int_one.internship_id,
            "two": int_two.internship_id,
            "closed": int_closed.internship_id,
        }
        db.close()

    def _headers(self, role, subject, email=None):
        token = create_access_token(
            profile_id=str(subject),
            email=email or f"{role}@example.test",
            role=role,
        )
        return {"Authorization": f"Bearer {token}"}

    def _student_headers(self, code="65010001"):
        return self._headers("student", code, f"{code}@example.test")

    def _advisor_headers(self, advisor_id=ADVISOR_A_ID, email="advisor-a-b4@example.test"):
        return self._headers("advisor", advisor_id, email)

    def _staff_headers(self):
        return self._headers("staff", STAFF_ID, "staff-b4@example.test")

    def _diary(self, start="2026-01-05", end="2026-01-11", **overrides):
        data = {
            "week_start_date": start,
            "week_end_date": end,
            "work_content": "Implemented the assigned feature.",
            "problems": "None",
            "total_hours": 40,
        }
        data.update(overrides)
        return data

    def _submit_diary(self, code="65010001", **overrides):
        return self.client.post(
            "/students/me/diaries",
            json=self._diary(**overrides),
            headers=self._student_headers(code),
        )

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
    # student diaries
    # ------------------------------------------------------------------
    def test_student_can_submit_and_list_own_diary(self):
        created = self._submit_diary()
        self.assertEqual(created.status_code, 201, created.text)
        body = created.json()
        self.assertEqual(body["student_id"], 1)
        self.assertEqual(body["company_name"], "B4 Company A")
        self.assertEqual(body["position_name"], "B4 Position A")
        self.assertEqual(body["status"], "pending")
        self.assertIsNone(body["reviewed_by"])

        listing = self.client.get(
            "/students/me/diaries", headers=self._student_headers()
        )
        self.assertEqual(listing.status_code, 200, listing.text)
        self.assertEqual(len(listing.json()), 1)
        self.assertEqual(
            listing.json()[0]["diary_id"], body["diary_id"]
        )

    def test_diary_duplicate_overlap_and_validation(self):
        first = self._submit_diary()
        self.assertEqual(first.status_code, 201, first.text)
        duplicate = self._submit_diary()
        self.assertEqual(duplicate.status_code, 409, duplicate.text)
        self.assertIn("overlap", duplicate.json()["detail"])
        overlap = self._submit_diary(start="2026-01-08", end="2026-01-14")
        self.assertEqual(overlap.status_code, 409, overlap.text)

        for payload in (
            self._diary(start="2026-01-11", end="2026-01-05"),
            self._diary(total_hours=0),
            self._diary(total_hours=169),
            self._diary(work_content="   "),
        ):
            with self.subTest(payload=payload):
                response = self.client.post(
                    "/students/me/diaries",
                    json=payload,
                    headers=self._student_headers(),
                )
                self.assertEqual(response.status_code, 422, response.text)

    def test_rejected_diary_can_be_resubmitted_for_same_week(self):
        """B4: a rejected week is editable by resubmitting; no new overlap 409."""
        from datetime import datetime, timezone

        from app.models.weekly_diary import WeeklyDiary

        first = self._submit_diary()
        self.assertEqual(first.status_code, 201, first.text)
        db = self.SessionLocal()
        row = db.query(WeeklyDiary).one()
        row.status = "rejected"
        row.review_note = "add detail"
        row.reviewed_at = datetime.now(timezone.utc)
        db.commit()
        db.close()

        again = self.client.post(
            "/students/me/diaries",
            json=self._diary(work_content="revised content"),
            headers=self._student_headers(),
        )
        self.assertEqual(again.status_code, 201, again.text)
        self.assertEqual(again.json()["status"], "pending")
        self.assertIsNone(again.json()["reviewed_at"])
        self.assertEqual(again.json()["diary_id"], first.json()["diary_id"])

        db = self.SessionLocal()
        self.assertEqual(db.query(WeeklyDiary).count(), 1)
        self.assertEqual(db.query(WeeklyDiary).one().work_content, "revised content")
        db.close()

        # a pending/approved week still blocks a duplicate
        dup = self._submit_diary()
        self.assertEqual(dup.status_code, 409, dup.text)

    def test_student_without_placed_internship_cannot_submit(self):
        response = self._submit_diary("65010005")
        self.assertEqual(response.status_code, 409, response.text)
        self.assertEqual(
            response.json()["detail"],
            "No active internship for this student",
        )

    def test_student_diary_endpoint_is_student_only(self):
        for role, subject, email in (
            ("advisor", ADVISOR_A_ID, "advisor-a-b4@example.test"),
            ("staff", STAFF_ID, "staff-b4@example.test"),
            ("mentor", uuid4(), "mentor@example.test"),
            ("admin", uuid4(), "admin@example.test"),
        ):
            with self.subTest(role=role):
                response = self.client.get(
                    "/students/me/diaries",
                    headers=self._headers(role, subject, email),
                )
                self.assertEqual(response.status_code, 403, response.text)

    # ------------------------------------------------------------------
    # advisor diaries
    # ------------------------------------------------------------------
    def test_advisor_sees_only_assigned_placed_diaries(self):
        self.assertEqual(self._submit_diary().status_code, 201)
        self.assertEqual(
            self._submit_diary("65010002").status_code, 201
        )

        advisor_a = self.client.get(
            "/advisors/me/diaries",
            headers=self._advisor_headers(),
        )
        self.assertEqual(advisor_a.status_code, 200, advisor_a.text)
        self.assertEqual(
            [row["student_id"] for row in advisor_a.json()], [1]
        )

        advisor_b = self.client.get(
            "/advisors/me/diaries",
            headers=self._advisor_headers(
                ADVISOR_B_ID, "advisor-b-b4@example.test"
            ),
        )
        self.assertEqual(advisor_b.status_code, 200, advisor_b.text)
        self.assertEqual(
            [row["student_id"] for row in advisor_b.json()], [2]
        )

    def test_advisor_review_approve_reject_and_idor(self):
        first = self._submit_diary()
        diary_id = first.json()["diary_id"]

        other = self.client.patch(
            f"/advisors/me/diaries/{diary_id}",
            json={"status": "approved"},
            headers=self._advisor_headers(
                ADVISOR_B_ID, "advisor-b-b4@example.test"
            ),
        )
        self.assertEqual(other.status_code, 403, other.text)
        self.assertEqual(other.json()["detail"], "Not your assigned student")

        approved = self.client.patch(
            f"/advisors/me/diaries/{diary_id}",
            json={"status": "approved", "review_note": "Good"},
            headers=self._advisor_headers(),
        )
        self.assertEqual(approved.status_code, 200, approved.text)
        self.assertEqual(approved.json()["status"], "approved")
        self.assertEqual(
            approved.json()["reviewed_by"], str(ADVISOR_A_ID)
        )
        self.assertIsNotNone(approved.json()["reviewed_at"])

        again = self.client.patch(
            f"/advisors/me/diaries/{diary_id}",
            json={"status": "rejected"},
            headers=self._advisor_headers(),
        )
        self.assertEqual(again.status_code, 409, again.text)

        second = self._submit_diary(start="2026-01-12", end="2026-01-18")
        rejected = self.client.patch(
            f"/advisors/me/diaries/{second.json()['diary_id']}",
            json={"status": "rejected", "review_note": "Needs detail"},
            headers=self._advisor_headers(),
        )
        self.assertEqual(rejected.status_code, 200, rejected.text)
        self.assertEqual(rejected.json()["status"], "rejected")

        invalid = self.client.patch(
            f"/advisors/me/diaries/{second.json()['diary_id']}",
            json={"status": "pending"},
            headers=self._advisor_headers(),
        )
        self.assertEqual(invalid.status_code, 422, invalid.text)

        missing = self.client.patch(
            f"/advisors/me/diaries/{uuid4()}",
            json={"status": "approved"},
            headers=self._advisor_headers(),
        )
        self.assertEqual(missing.status_code, 404, missing.text)

        self.assertEqual(len(self._audit("diary.submit")), 2)
        self.assertEqual(len(self._audit("diary.review")), 2)

    def test_advisor_diary_endpoint_is_advisor_only(self):
        for role, subject, email in (
            ("student", "65010001", "65010001@example.test"),
            ("staff", STAFF_ID, "staff-b4@example.test"),
            ("mentor", uuid4(), "mentor@example.test"),
            ("admin", uuid4(), "admin@example.test"),
        ):
            with self.subTest(role=role):
                response = self.client.get(
                    "/advisors/me/diaries",
                    headers=self._headers(role, subject, email),
                )
                self.assertEqual(response.status_code, 403, response.text)

    # ------------------------------------------------------------------
    # visits
    # ------------------------------------------------------------------
    def _visit(self, internship_id=None, visitor_role="staff", visitor_id=STAFF_ID, **overrides):
        data = {
            "internship_id": str(internship_id or self.internships["one"]),
            "visitor_role": visitor_role,
            "visitor_id": str(visitor_id),
            "visit_date": "2026-01-15",
            "summary": "Visited the workplace.",
            "recommendation": "Continue the current plan.",
            "status": "completed",
        }
        data.update(overrides)
        return data

    def test_staff_visit_crud_and_audit(self):
        created = self.client.post(
            "/staffs/visits",
            json=self._visit(),
            headers=self._staff_headers(),
        )
        self.assertEqual(created.status_code, 201, created.text)
        visit_id = created.json()["visit_id"]
        self.assertEqual(created.json()["visitor_name"], "Staff B4")
        self.assertEqual(created.json()["company_name"], "B4 Company A")

        advisor_visit = self.client.post(
            "/staffs/visits",
            json=self._visit(
                visitor_role="advisor", visitor_id=ADVISOR_A_ID
            ),
            headers=self._staff_headers(),
        )
        self.assertEqual(advisor_visit.status_code, 201, advisor_visit.text)
        self.assertEqual(
            advisor_visit.json()["visitor_name"], "Advisor A"
        )

        listing = self.client.get(
            "/staffs/visits?status=completed",
            headers=self._staff_headers(),
        )
        self.assertEqual(listing.status_code, 200, listing.text)
        self.assertEqual(len(listing.json()), 2)

        updated = self.client.patch(
            f"/staffs/visits/{visit_id}",
            json={"summary": "Updated summary", "status": "completed"},
            headers=self._staff_headers(),
        )
        self.assertEqual(updated.status_code, 200, updated.text)
        self.assertEqual(updated.json()["summary"], "Updated summary")

        deleted = self.client.delete(
            f"/staffs/visits/{visit_id}", headers=self._staff_headers()
        )
        self.assertEqual(deleted.status_code, 200, deleted.text)
        self.assertTrue(deleted.json()["success"])

        self.assertEqual(len(self._audit("visit.create")), 2)
        self.assertEqual(len(self._audit("visit.update")), 1)
        self.assertEqual(len(self._audit("visit.delete")), 1)

    def test_visit_validation_and_rbac(self):
        invalid_visitor = self.client.post(
            "/staffs/visits",
            json=self._visit(visitor_role="advisor", visitor_id=uuid4()),
            headers=self._staff_headers(),
        )
        self.assertEqual(invalid_visitor.status_code, 404, invalid_visitor.text)

        closed = self.client.post(
            "/staffs/visits",
            json=self._visit(internship_id=self.internships["closed"]),
            headers=self._staff_headers(),
        )
        self.assertEqual(closed.status_code, 409, closed.text)

        missing_update = self.client.patch(
            f"/staffs/visits/{uuid4()}",
            json={"summary": "x"},
            headers=self._staff_headers(),
        )
        self.assertEqual(missing_update.status_code, 404, missing_update.text)

        for role, subject, email in (
            ("student", "65010001", "65010001@example.test"),
            ("advisor", ADVISOR_A_ID, "advisor-a-b4@example.test"),
            ("mentor", uuid4(), "mentor@example.test"),
            ("admin", uuid4(), "admin@example.test"),
        ):
            with self.subTest(role=role):
                response = self.client.get(
                    "/staffs/visits",
                    headers=self._headers(role, subject, email),
                )
                self.assertEqual(response.status_code, 403, response.text)

    def test_advisor_visits_are_placed_and_assigned_only(self):
        self.client.post(
            "/staffs/visits",
            json=self._visit(),
            headers=self._staff_headers(),
        )
        self.client.post(
            "/staffs/visits",
            json=self._visit(
                internship_id=self.internships["two"],
                visitor_role="advisor",
                visitor_id=ADVISOR_B_ID,
            ),
            headers=self._staff_headers(),
        )

        advisor_a = self.client.get(
            "/advisors/me/visits", headers=self._advisor_headers()
        )
        self.assertEqual(advisor_a.status_code, 200, advisor_a.text)
        self.assertEqual(
            [row["student_id"] for row in advisor_a.json()], [1]
        )

        advisor_b = self.client.get(
            "/advisors/me/visits",
            headers=self._advisor_headers(
                ADVISOR_B_ID, "advisor-b-b4@example.test"
            ),
        )
        self.assertEqual(advisor_b.status_code, 200, advisor_b.text)
        self.assertEqual(
            [row["student_id"] for row in advisor_b.json()], [2]
        )

    # ------------------------------------------------------------------
    # examinations
    # ------------------------------------------------------------------
    def _exam(self, internship_id=None, **overrides):
        data = {
            "internship_id": str(internship_id or self.internships["one"]),
            "exam_date": "2026-02-20T09:00:00+07:00",
            "location": "Room 101",
            "examiners": "Examiner One, Examiner Two",
            "status": "scheduled",
        }
        data.update(overrides)
        return data

    def test_staff_examination_schedule_result_and_student_read(self):
        created = self.client.post(
            "/staffs/examinations",
            json=self._exam(),
            headers=self._staff_headers(),
        )
        self.assertEqual(created.status_code, 201, created.text)
        exam_id = created.json()["examination_id"]
        self.assertEqual(created.json()["student_id"], 1)

        duplicate = self.client.post(
            "/staffs/examinations",
            json=self._exam(),
            headers=self._staff_headers(),
        )
        self.assertEqual(duplicate.status_code, 409, duplicate.text)

        updated = self.client.patch(
            f"/staffs/examinations/{exam_id}",
            json={
                "result": "Passed",
                "grade": "A",
                "status": "completed",
            },
            headers=self._staff_headers(),
        )
        self.assertEqual(updated.status_code, 200, updated.text)
        self.assertEqual(updated.json()["result"], "Passed")
        self.assertEqual(updated.json()["grade"], "A")

        student = self.client.get(
            "/students/me/examinations", headers=self._student_headers()
        )
        self.assertEqual(student.status_code, 200, student.text)
        self.assertEqual(len(student.json()), 1)
        self.assertEqual(student.json()[0]["examination_id"], exam_id)

        other_student = self.client.get(
            "/students/me/examinations",
            headers=self._student_headers("65010002"),
        )
        self.assertEqual(other_student.status_code, 200, other_student.text)
        self.assertEqual(other_student.json(), [])

        records = self.client.get(
            f"/staffs/internships/{self.internships['one']}/visits-examinations",
            headers=self._staff_headers(),
        )
        self.assertEqual(records.status_code, 200, records.text)
        self.assertEqual(len(records.json()["examinations"]), 1)

        for action in ("examination.schedule", "examination.update"):
            self.assertEqual(len(self._audit(action)), 1, action)

    def test_examination_validation_and_rbac(self):
        naive = self.client.post(
            "/staffs/examinations",
            json=self._exam(exam_date="2026-02-20T09:00:00"),
            headers=self._staff_headers(),
        )
        self.assertEqual(naive.status_code, 422, naive.text)

        closed = self.client.post(
            "/staffs/examinations",
            json=self._exam(internship_id=self.internships["closed"]),
            headers=self._staff_headers(),
        )
        self.assertEqual(closed.status_code, 409, closed.text)

        missing_update = self.client.patch(
            f"/staffs/examinations/{uuid4()}",
            json={"result": "x"},
            headers=self._staff_headers(),
        )
        self.assertEqual(missing_update.status_code, 404, missing_update.text)

        for role, subject, email in (
            ("student", "65010001", "65010001@example.test"),
            ("advisor", ADVISOR_A_ID, "advisor-a-b4@example.test"),
            ("mentor", uuid4(), "mentor@example.test"),
            ("admin", uuid4(), "admin@example.test"),
        ):
            with self.subTest(role=role):
                response = self.client.get(
                    "/staffs/examinations",
                    headers=self._headers(role, subject, email),
                )
                self.assertEqual(response.status_code, 403, response.text)

    def test_student_cannot_use_staff_examination_endpoints(self):
        for path, method in (
            ("/staffs/examinations", "post"),
            ("/staffs/visits", "post"),
        ):
            with self.subTest(path=path):
                response = getattr(self.client, method)(
                    path,
                    json=self._exam() if "examinations" in path else self._visit(),
                    headers=self._student_headers(),
                )
                self.assertEqual(response.status_code, 403, response.text)


class B4AuditHookSourceTests(unittest.TestCase):
    def test_b4_actions_are_hooked(self):
        root = Path(__file__).resolve().parents[1]
        expected = {
            "app/routers/weekly_diary.py": [
                "diary.submit",
                "diary.review",
            ],
            "app/routers/coop_visit.py": [
                "visit.create",
                "visit.update",
                "visit.delete",
            ],
            "app/routers/examination.py": [
                "examination.schedule",
                "examination.update",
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
