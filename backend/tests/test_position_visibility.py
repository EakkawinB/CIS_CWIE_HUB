"""What a student may see and apply to (R12: proposal positions; company status)."""

import os
import unittest
from datetime import datetime, timezone
from uuid import uuid4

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
from app.core.dependencies import get_current_user  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.models.academic_year import AcademicYear  # noqa: E402
from app.models.company import Company  # noqa: E402
from app.models.position import Position  # noqa: E402
from app.models.student import Student  # noqa: E402
from app.models.application import StudentApplication  # noqa: E402
from app.routers import application, company, position  # noqa: E402

test_app = FastAPI()
for router in (company.router, position.router, application.router):
    test_app.include_router(router)

ME, OTHER = "6704062600001", "6704062600002"


class PositionVisibilityTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)

        @event.listens_for(self.engine, "connect")
        def _register_uuid_function(dbapi_connection, _record):
            dbapi_connection.create_function("gen_random_uuid", 0, lambda: uuid4().hex)

        Base.metadata.create_all(self.engine)
        self.SessionLocal = sessionmaker(bind=self.engine, autoflush=False, autocommit=False)

        def override_get_db():
            db = self.SessionLocal()
            try:
                yield db
            finally:
                db.close()

        test_app.dependency_overrides[get_db] = override_get_db
        self.addCleanup(test_app.dependency_overrides.clear)
        self.addCleanup(self.engine.dispose)
        self.client = TestClient(test_app)

        now = datetime.now(timezone.utc)
        year = uuid4()
        self.add(AcademicYear(year_id=year, year_be=2569, year_ce=2026, semester=1, is_current=True,
                              created_at=now, updated_at=now))
        for row_id, code in ((1, ME), (2, OTHER)):
            self.add(Student(id=row_id, student_id=code, email=f"s{code}@email.kmutnb.ac.th",
                             academic_year_id=year, first_name="ก", last_name="ข"))

        self.active = self.company("Open Co")
        self.paused = self.company("Paused Co", status="paused")
        self.blocked = self.company("Blocked Co", status="blocked")
        self.gone = self.company("Gone Co", is_active=False)
        self.shared = self.position(self.active, "Shared")
        self.mine = self.position(self.active, "My proposal", proposed_by_student_id=1)
        self.theirs = self.position(self.active, "Their proposal", proposed_by_student_id=2)
        self.hidden = [self.position(c, f"Hidden {n}") for n, c in enumerate((self.paused, self.blocked, self.gone))]
        self.sign_in("student")

    # -- helpers ---------------------------------------------------------

    def add(self, *rows):
        with self.SessionLocal() as db:
            db.add_all(rows)
            db.commit()

    def company(self, name, **fields):
        company_id = uuid4()
        self.add(Company(company_id=company_id, company_name=name, **fields))
        return company_id

    def position(self, company_id, name, **fields):
        position_id = uuid4()
        self.add(Position(position_id=position_id, company_id=company_id, position_name=name, status="open", **fields))
        return position_id

    def sign_in(self, role):
        subject = ME if role == "student" else str(uuid4())
        test_app.dependency_overrides[get_current_user] = lambda: {"sub": subject, "role": role}

    def names(self, path, key="position_name"):
        response = self.client.get(path)
        self.assertEqual(response.status_code, 200, response.text)
        return sorted(row[key] for row in response.json())

    # -- student ---------------------------------------------------------

    def test_positions_are_the_shared_ones_and_the_students_own_proposal(self):
        self.assertEqual(self.names("/positions"), ["My proposal", "Shared"])

    def test_a_position_that_is_not_listed_cannot_be_read_by_id(self):
        for position_id in (self.theirs, *self.hidden):
            self.assertEqual(self.client.get(f"/positions/{position_id}").status_code, 404)
        self.assertEqual(self.client.get(f"/positions/{self.mine}").status_code, 200)

    def test_only_active_companies_are_listed_or_read(self):
        self.assertEqual(self.names("/companies", "company_name"), ["Open Co"])
        for company_id in (self.paused, self.blocked, self.gone):
            self.assertEqual(self.client.get(f"/companies/{company_id}").status_code, 404)

    def test_browse_holds_no_hidden_company_or_position(self):
        for query in ("", "?position_status=open"):
            with self.subTest(query=query):
                body = self.client.get(f"/companies/browse{query}").json()
                self.assertEqual([c["company_name"] for c in body], ["Open Co"])
                self.assertEqual(sorted(p["position_name"] for p in body[0]["positions"]), ["My proposal", "Shared"])

    def test_browse_search_does_not_find_another_students_proposal(self):
        self.assertEqual(self.client.get("/companies/browse?search=Their").json(), [])
        self.assertEqual(len(self.client.get("/companies/browse?search=My prop").json()), 1)

    def test_a_student_cannot_apply_to_a_position_they_cannot_see(self):
        for position_id in (self.theirs, *self.hidden):
            response = self.client.post("/applications", json={"position_id": str(position_id)})
            self.assertEqual(response.status_code, 404, response.text)
        with self.SessionLocal() as db:
            self.assertEqual(db.query(StudentApplication).count(), 0)

    def test_a_student_can_apply_to_their_own_proposal(self):
        response = self.client.post("/applications", json={"position_id": str(self.mine)})
        self.assertEqual(response.status_code, 201, response.text)

    # -- others ----------------------------------------------------------

    def test_staff_still_see_everything(self):
        self.sign_in("staff")
        self.assertEqual(len(self.names("/positions")), 6)
        self.assertEqual(len(self.names("/companies", "company_name")), 4)


if __name__ == "__main__":
    unittest.main()
