"""B8: uploading a resume when one exists must replace it, not 409."""

import os
import unittest
from unittest.mock import patch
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
def _jsonb_sqlite(type_, compiler, **kw):
    return "JSON"


from app import models  # noqa: E402,F401
from app.core.security import create_access_token  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.models.document import Document  # noqa: E402
from app.models.student import Student  # noqa: E402
from app.routers import document as document_router  # noqa: E402

test_app = FastAPI()
test_app.include_router(document_router.router)

PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n"
YEAR_KW = (
    {"academic_year_id": UUID("c0000000-0000-4000-8000-000000000003")}
    if "academic_year_id" in Student.__table__.columns
    else {}
)


class ResumeReplaceTests(unittest.TestCase):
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

        db = self.Session()
        db.add(
            Student(
                id=1, student_id="65010001", email="s1@example.test",
                first_name="A", last_name="B", gpax=3.0, **YEAR_KW,
            )
        )
        db.commit()
        db.close()
        token = create_access_token(
            profile_id="65010001", email="s1@example.test", role="student"
        )
        self.h = {"Authorization": f"Bearer {token}"}

        up = patch.object(document_router, "upload_file")
        de = patch.object(document_router, "delete_file")
        self.upload = up.start()
        self.delete = de.start()
        self.addCleanup(up.stop)
        self.addCleanup(de.stop)

    def _post(self):
        return self.client.post(
            "/documents/resume/upload",
            files={"file": ("cv.pdf", PDF, "application/pdf")},
            headers=self.h,
        )

    def test_second_upload_replaces_file_and_deletes_old_one(self):
        first = self._post()
        self.assertEqual(first.status_code, 201, first.text)
        db = self.Session()
        old_path = db.query(Document).one().file_url
        db.close()

        second = self._post()
        self.assertEqual(second.status_code, 201, second.text)

        db = self.Session()
        rows = db.query(Document).all()
        self.assertEqual(len(rows), 1)
        self.assertNotEqual(rows[0].file_url, old_path)
        db.close()
        self.delete.assert_called_once_with(old_path)

    def test_failed_upload_keeps_existing_resume(self):
        self.assertEqual(self._post().status_code, 201)
        db = self.Session()
        old_path = db.query(Document).one().file_url
        db.close()

        self.upload.side_effect = RuntimeError("storage down")
        res = self._post()
        self.assertEqual(res.status_code, 500, res.text)

        db = self.Session()
        self.assertEqual(db.query(Document).one().file_url, old_path)
        db.close()
        self.delete.assert_not_called()
