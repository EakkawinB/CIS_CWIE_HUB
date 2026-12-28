"""B5: the exam form needs placed students even after an advisor is assigned."""

import os
import unittest
from unittest.mock import patch
from uuid import UUID, uuid4

os.environ["PYTHONDONTWRITEBYTECODE"] = "1"

from sqlalchemy import create_engine, event
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool


@compiles(JSONB, "sqlite")
def _jsonb_sqlite(type_, compiler, **kw):
    return "JSON"


from app import models  # noqa: E402,F401
from app.database import Base  # noqa: E402
from app.models.advisor_assignment import AdvisorStudentAssignment  # noqa: E402
from app.models.application import StudentApplication  # noqa: E402
from app.models.company import Company  # noqa: E402
from app.models.internship import Internship  # noqa: E402
from app.models.position import Position  # noqa: E402
from app.models.student import Student  # noqa: E402
from app.services import advisor_assignment_service as svc  # noqa: E402

YEAR_KW = (
    {"academic_year_id": UUID("c0000000-0000-4000-8000-000000000003")}
    if "academic_year_id" in Student.__table__.columns
    else {}
)


class EligibleStudentsScopeTests(unittest.TestCase):
    def setUp(self):
        engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )

        @event.listens_for(engine, "connect")
        def _uuid(conn, _rec):
            conn.create_function("gen_random_uuid", 0, lambda: uuid4().hex)

        Base.metadata.create_all(engine)
        self.addCleanup(engine.dispose)
        self.db = sessionmaker(bind=engine, autoflush=False)()
        self.addCleanup(self.db.close)

        company = Company(company_id=uuid4(), company_name="Acme", is_active=True)
        position = Position(
            position_id=uuid4(), company_id=company.company_id,
            position_name="Dev", status="open",
        )
        self.db.add_all([company, position])
        for sid, code in ((1, "65010001"), (2, "65010002")):
            self.db.add(
                Student(
                    id=sid, student_id=code, email=f"s{sid}@example.test",
                    first_name="S", last_name=str(sid), gpax=3.0, **YEAR_KW,
                )
            )
            app_id = uuid4()
            self.db.add(
                StudentApplication(
                    application_id=app_id, student_id=sid,
                    position_id=position.position_id, status="confirmed",
                )
            )
            self.db.add(
                Internship(
                    internship_id=uuid4(), application_id=app_id, student_id=sid,
                    position_id=position.position_id, status="placed",
                )
            )
        # student 1 already has an advisor
        self.db.add(
            AdvisorStudentAssignment(
                assignment_id=uuid4(), student_id=1, advisor_id=uuid4()
            )
        )
        self.db.commit()
        p = patch.object(svc, "_get_staff_for_user", return_value=object())
        p.start()
        self.addCleanup(p.stop)

    def _codes(self, **kw):
        rows = svc.list_eligible_students(self.db, {"sub": "x"}, **kw)
        return [r.student_code for r in rows]

    def test_default_lists_only_unassigned_students(self):
        self.assertEqual(self._codes(), ["65010002"])

    def test_include_assigned_returns_all_placed_students(self):
        self.assertEqual(
            self._codes(include_assigned=True), ["65010001", "65010002"]
        )
