"""B2/B9: deleting companies/positions must deactivate, never orphan rows."""

import os
import unittest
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
def _jsonb_sqlite(type_, compiler, **kw):
    return "JSON"


from app import models  # noqa: E402,F401
from app.core.security import create_access_token  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.models.company import Company  # noqa: E402
from app.models.position import Position  # noqa: E402
from app.models.application import StudentApplication  # noqa: E402
from app.routers import company as company_router  # noqa: E402
from app.routers import position as position_router  # noqa: E402

test_app = FastAPI()
test_app.include_router(company_router.router)
test_app.include_router(position_router.router)


class SoftDeleteTests(unittest.TestCase):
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
        self.Session = sessionmaker(bind=engine, autoflush=False, autocommit=False)

        def override():
            db = self.Session()
            try:
                yield db
            finally:
                db.close()

        test_app.dependency_overrides[get_db] = override
        self.addCleanup(test_app.dependency_overrides.pop, get_db, None)
        self.addCleanup(engine.dispose)
        self.client = TestClient(test_app)

        self.company_id = uuid4()
        self.position_id = uuid4()
        db = self.Session()
        db.add(Company(company_id=self.company_id, company_name="Acme", is_active=True))
        db.add(
            Position(
                position_id=self.position_id,
                company_id=self.company_id,
                position_name="Dev",
                status="open",
            )
        )
        db.commit()
        db.close()
        token = create_access_token(
            profile_id=str(uuid4()), email="staff@example.test", role="staff"
        )
        self.h = {"Authorization": f"Bearer {token}"}

    def test_delete_company_deactivates_and_keeps_positions_readable(self):
        res = self.client.delete(f"/companies/{self.company_id}", headers=self.h)
        self.assertEqual(res.status_code, 200, res.text)

        db = self.Session()
        company = db.get(Company, self.company_id)
        position = db.get(Position, self.position_id)
        self.assertIsNotNone(company)
        self.assertFalse(company.is_active)
        self.assertEqual(position.company_id, self.company_id)
        self.assertEqual(position.status, "closed")
        db.close()

        listing = self.client.get("/positions", headers=self.h)
        self.assertEqual(listing.status_code, 200, listing.text)

    def test_delete_position_with_applications_closes_it(self):
        db = self.Session()
        db.add(StudentApplication(student_id=1, position_id=self.position_id))
        db.commit()
        db.close()

        res = self.client.delete(f"/positions/{self.position_id}", headers=self.h)
        self.assertEqual(res.status_code, 204, res.text)

        db = self.Session()
        position = db.get(Position, self.position_id)
        self.assertIsNotNone(position)
        self.assertEqual(position.status, "closed")
        self.assertEqual(db.query(StudentApplication).count(), 1)
        db.close()

    def test_delete_unknown_ids_are_404(self):
        self.assertEqual(
            self.client.delete(f"/companies/{uuid4()}", headers=self.h).status_code, 404
        )
        self.assertEqual(
            self.client.delete(f"/positions/{uuid4()}", headers=self.h).status_code, 404
        )
