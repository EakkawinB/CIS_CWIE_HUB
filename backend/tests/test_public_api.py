"""Offline tests for the unauthenticated landing and sign-in endpoints."""

import os
import unittest
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from unittest.mock import patch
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
from app.core import rate_limit  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.models.academic_year import AcademicYear  # noqa: E402
from app.models.company import Company  # noqa: E402
from app.models.cwie_setting import CwieSetting  # noqa: E402
from app.models.internship import Internship  # noqa: E402
from app.models.position import Position  # noqa: E402
from app.models.system_setting import SystemSetting  # noqa: E402
from app.routers import public as public_router  # noqa: E402
from tests.fake_redis import FakeRedis  # noqa: E402


test_app = FastAPI()
test_app.include_router(public_router.router)

TODAY = datetime.now(timezone(timedelta(hours=7))).date()


class PublicApiTests(unittest.TestCase):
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
        self.addCleanup(test_app.dependency_overrides.pop, get_db, None)
        self.addCleanup(self.engine.dispose)

        self.redis = FakeRedis()

        async def fake_get_redis():
            return self.redis

        patcher = patch.object(rate_limit, "get_redis", fake_get_redis)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.client = TestClient(test_app)

    # -- helpers ---------------------------------------------------------

    def add(self, *rows):
        with self.SessionLocal() as db:
            db.add_all(rows)
            db.commit()

    def company(self, name="Acme", **fields):
        company_id = uuid4()
        self.add(Company(company_id=company_id, company_name=name, **fields))
        return company_id

    def position(self, company_id, name, **fields):
        position_id = uuid4()
        fields.setdefault("status", "open")
        self.add(
            Position(
                position_id=position_id,
                company_id=company_id,
                position_name=name,
                **fields,
            )
        )
        return position_id

    def place(self, position_id, student_row_id, status="placed"):
        self.add(
            Internship(
                internship_id=uuid4(),
                application_id=uuid4(),
                student_id=student_row_id,
                position_id=position_id,
                status=status,
                **({"closed_at": datetime.now(timezone.utc), "closed_by_staff_id": uuid4()} if status == "closed" else {}),
            )
        )

    def landing(self):
        response = self.client.get("/public/landing")
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def names(self):
        return [p["position_name"] for p in self.landing()["positions"]]

    # -- positions -------------------------------------------------------

    def test_positions_hide_closed_expired_inactive_paused_blocked_proposed_and_full(self):
        open_company = self.company("Open Co")
        self.position(open_company, "shown", application_deadline=TODAY)
        self.position(open_company, "closed", status="closed")
        self.position(open_company, "expired", application_deadline=TODAY - timedelta(days=1))
        self.position(open_company, "proposed", proposed_by_student_id=1)
        full = self.position(open_company, "full", capacity=1)
        self.place(full, 1)
        for name, fields in (
            ("deleted", {"is_active": False}),
            ("paused", {"status": "paused"}),
            ("blocked", {"status": "blocked"}),
        ):
            self.position(self.company(f"{name} co", **fields), name)

        self.assertEqual(self.names(), ["shown"])

    def test_position_with_a_closed_placement_or_no_capacity_still_shows(self):
        company = self.company()
        freed = self.position(company, "freed", capacity=1)
        self.place(freed, 1, status="closed")
        unlimited = self.position(company, "unlimited")
        self.place(unlimited, 2)

        self.assertEqual(sorted(self.names()), ["freed", "unlimited"])

    def test_positions_nearest_deadline_first_nulls_last_max_three(self):
        company = self.company()
        self.position(company, "none")
        self.position(company, "later", application_deadline=TODAY + timedelta(days=30))
        self.position(company, "soon", application_deadline=TODAY + timedelta(days=1))
        self.position(company, "middle", application_deadline=TODAY + timedelta(days=10))

        self.assertEqual(self.names(), ["soon", "middle", "later"])

    # -- companies -------------------------------------------------------

    def test_companies_only_flagged_active_and_logo_only_https(self):
        self.company("Secure", show_on_landing=True, logo_url="https://example.com/a.png")
        self.company("Plain", show_on_landing=True, logo_url="http://example.com/b.png")
        self.company("Script", show_on_landing=True, logo_url="javascript:alert(1)")
        self.company("Unflagged")
        self.company("Gone", show_on_landing=True, is_active=False)
        self.company("Blocked", show_on_landing=True, status="blocked")

        logos = {c["company_name"]: c["logo_url"] for c in self.landing()["companies"]}

        self.assertEqual(
            logos,
            {"Secure": "https://example.com/a.png", "Plain": None, "Script": None},
        )

    # -- eligibility -----------------------------------------------------

    def _year(self, year_be, current):
        year_id = uuid4()
        self.add(AcademicYear(year_id=year_id, year_be=year_be, year_ce=year_be - 543, is_current=current))
        return year_id

    def test_eligibility_reads_current_year_only(self):
        old = self._year(2568, False)
        now = self._year(2569, True)
        self.add(
            CwieSetting(cwie_setting_id=uuid4(), academic_year_id=old, min_gpax=Decimal("3.00"), min_earned_credits=10),
            CwieSetting(cwie_setting_id=uuid4(), academic_year_id=now, min_gpax=Decimal("2.25"), max_earned_credits=110),
        )

        eligibility = self.landing()["eligibility"]

        self.assertEqual(eligibility, {"min_gpax": 2.25, "min_earned_credits": None, "max_earned_credits": 110})
        self.assertIsInstance(eligibility["min_gpax"], float)

    def test_eligibility_null_when_no_row(self):
        self._year(2569, True)

        self.assertEqual(
            self.landing()["eligibility"],
            {"min_gpax": None, "min_earned_credits": None, "max_earned_credits": None},
        )

    # -- shape -----------------------------------------------------------

    def test_response_exposes_no_other_fields(self):
        company = self.company("Open Co", show_on_landing=True, email="hr@example.com", phone="000")
        self.position(company, "shown", salary=Decimal("500"))

        body = self.landing()

        self.assertEqual(set(body), {"positions", "companies", "eligibility"})
        self.assertEqual(
            set(body["positions"][0]),
            {"position_id", "position_name", "company_name", "province", "application_deadline"},
        )
        self.assertEqual(set(body["companies"][0]), {"company_id", "company_name", "logo_url"})

    # -- OTP policy ------------------------------------------------------

    def test_otp_policy_defaults_without_row(self):
        self.assertEqual(
            self.client.get("/public/otp-policy").json(),
            {"expires_seconds": 300, "max_attempts": 5, "lock_seconds": 600, "resend_seconds": 30, "internal_otp_enabled": True},
        )

    def test_otp_policy_reads_the_settings_row(self):
        self.add(SystemSetting(id=1, otp_ttl_seconds=120, otp_max_attempts=3, otp_lock_seconds=600, otp_resend_seconds=45))

        self.assertEqual(
            self.client.get("/public/otp-policy").json(),
            {"expires_seconds": 120, "max_attempts": 3, "lock_seconds": 600, "resend_seconds": 45, "internal_otp_enabled": True},
        )

    # -- rate limit ------------------------------------------------------

    def test_rate_limit_answers_429_after_300_requests(self):
        for _ in range(300):
            self.assertEqual(self.client.get("/public/otp-policy").status_code, 200)

        blocked = self.client.get("/public/otp-policy")

        self.assertEqual(blocked.status_code, 429)
        self.assertIn("Retry-After", blocked.headers)

    def test_requests_pass_when_redis_is_down(self):
        self.redis.fail = True

        self.assertEqual(self.client.get("/public/landing").status_code, 200)


class CorsTests(unittest.TestCase):
    def test_the_browser_may_read_how_long_a_lock_lasts(self):
        from app.main import app

        response = TestClient(app).get(
            "/", headers={"Origin": "http://localhost:3000"}
        )

        self.assertIn(
            "Retry-After", response.headers["access-control-expose-headers"]
        )


if __name__ == "__main__":
    unittest.main()
