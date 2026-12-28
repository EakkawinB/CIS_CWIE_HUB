"""Shared fixtures for the module 2b session tests (CLAUDE.md R13, R17, R23).

Offline: in-memory SQLite and a fake Redis, no real database or Redis.
"""

import asyncio
import os
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch
from uuid import UUID, uuid4

os.environ["PYTHONDONTWRITEBYTECODE"] = "1"

from fastapi import APIRouter, Depends, FastAPI, Response
from fastapi.testclient import TestClient
from jose import jwt
from sqlalchemy import create_engine, event
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool


@compiles(JSONB, "sqlite")
def _jsonb_sqlite(type_, compiler, **kw):
    return "JSON"


from app import models  # noqa: E402,F401
from app.config import settings  # noqa: E402
from app.core import dependencies  # noqa: E402
from app.core.dependencies import get_current_user  # noqa: E402
from app.core.security import create_access_token  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.models.audit_log import AuditLog  # noqa: E402
from app.models.user import User  # noqa: E402
from app.models.user_session import UserSession  # noqa: E402
from app.routers import admin as admin_router  # noqa: E402
from app.routers import auth as auth_router  # noqa: E402
from app.routers import sso as sso_router  # noqa: E402
from app.services import sso_service  # noqa: E402
from app.services import session_service  # noqa: E402
from tests.fake_redis import FakeRedis  # noqa: E402


USER_ID = UUID("c0000000-0000-4000-8000-000000000001")
OTHER_ID = UUID("c0000000-0000-4000-8000-000000000002")
ADMIN_ID = UUID("c0000000-0000-4000-8000-0000000000a1")


def run(coro):
    return asyncio.run(coro)


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


probe = APIRouter()


@probe.get("/probe")
def probe_get(current_user=Depends(get_current_user)):
    return {"role": current_user["role"], "jti": current_user.get("jti")}


@probe.post("/probe")
def probe_post(current_user=Depends(get_current_user)):
    return {"ok": True}


class Base2b(unittest.TestCase):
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
        self.addCleanup(engine.dispose)

        db = self.Session()
        db.add_all(
            [
                User(user_id=USER_ID, email="s1@email.kmutnb.ac.th", role="student",
                     is_active=True, status="active"),
                User(user_id=OTHER_ID, email="s2@email.kmutnb.ac.th", role="student",
                     is_active=True, status="active"),
                User(user_id=ADMIN_ID, email="admin@email.kmutnb.ac.th", role="admin",
                     is_active=True, status="active"),
            ]
        )
        db.commit()
        db.close()

        self.clock = Clock()
        self.redis = FakeRedis(clock=self.clock)
        p = patch.object(session_service, "get_redis", new=AsyncMock(return_value=self.redis))
        p.start()
        self.addCleanup(p.stop)

        self.app = FastAPI()
        self.app.include_router(probe)
        self.app.include_router(auth_router.router)
        self.app.include_router(admin_router.router)

        def override():
            db = self.Session()
            try:
                yield db
            finally:
                db.close()

        self.app.dependency_overrides[get_db] = override
        self.client = TestClient(self.app)

    def issue(self, user_id=USER_ID, email="s1@email.kmutnb.ac.th", role="student",
              method="otp", ip="203.0.113.7", agent="pytest"):
        db = self.Session()
        try:
            return run(
                session_service.issue_session(
                    db,
                    user_id=user_id,
                    profile_id=str(user_id),
                    email=email,
                    role=role,
                    login_method=method,
                    ip=ip,
                    user_agent=agent,
                )
            )
        finally:
            db.close()

    def row(self, jti):
        db = self.Session()
        try:
            return db.query(UserSession).filter(UserSession.token_id == jti).one()
        finally:
            db.close()

    @staticmethod
    def cookie(token):
        return {"Cookie": f"{settings.SESSION_COOKIE_NAME}={token}"}
