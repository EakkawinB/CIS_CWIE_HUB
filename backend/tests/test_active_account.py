"""Tokens must stop working once the account is suspended or deleted."""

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
def _jsonb_sqlite(type_, compiler, **kw):
    return "JSON"


from app import models  # noqa: E402,F401
from app.core.security import create_access_token  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.models.user import User  # noqa: E402
from app.routers import admin as admin_router  # noqa: E402

test_app = FastAPI()
test_app.include_router(admin_router.router)

ADMIN_ID = UUID("b0000000-0000-4000-8000-0000000000e1")
OTHER_ADMIN_ID = UUID("b0000000-0000-4000-8000-0000000000e2")


class ActiveAccountTests(unittest.TestCase):
    real_account_check = True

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
        db.add_all(
            [
                User(user_id=ADMIN_ID, email="a1@example.test", role="admin",
                     is_active=True, status="active"),
                User(user_id=OTHER_ADMIN_ID, email="a2@example.test", role="admin",
                     is_active=True, status="active"),
            ]
        )
        db.commit()
        db.close()

    def _h(self, uid, email):
        token = create_access_token(profile_id=str(uid), email=email, role="admin")
        return {"Authorization": f"Bearer {token}"}

    def test_active_user_token_works(self):
        res = self.client.get("/admin/users", headers=self._h(ADMIN_ID, "a1@example.test"))
        self.assertEqual(res.status_code, 200, res.text)

    def test_suspended_user_token_is_rejected_immediately(self):
        victim = self._h(OTHER_ADMIN_ID, "a2@example.test")
        self.assertEqual(self.client.get("/admin/users", headers=victim).status_code, 200)
        res = self.client.patch(
            f"/admin/users/{OTHER_ADMIN_ID}/suspend",
            headers=self._h(ADMIN_ID, "a1@example.test"),
        )
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(self.client.get("/admin/users", headers=victim).status_code, 401)

    def test_token_for_unknown_user_is_rejected(self):
        ghost = self._h(uuid4(), "ghost@example.test")
        self.assertEqual(self.client.get("/admin/users", headers=ghost).status_code, 401)

    def test_email_match_is_case_insensitive(self):
        res = self.client.get("/admin/users", headers=self._h(ADMIN_ID, "A1@Example.test"))
        self.assertEqual(res.status_code, 200, res.text)
