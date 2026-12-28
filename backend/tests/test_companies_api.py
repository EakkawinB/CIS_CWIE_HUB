"""Companies, positions and job fields as Department staff edit them (R7, R12, R30)."""

import os
import unittest
from datetime import datetime, timezone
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
from app.core.dependencies import get_current_user  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.models.audit_log import AuditLog  # noqa: E402
from app.models.company import Company  # noqa: E402
from app.models.internship import Internship  # noqa: E402
from app.models.job_field import JobField  # noqa: E402
from app.models.position import Position  # noqa: E402
from app.models.student import Student  # noqa: E402
from app.routers import company, job_field, position  # noqa: E402

test_app = FastAPI()
for router in (company.router, position.router, job_field.router):
    test_app.include_router(router)

ME = "6704062600001"


class CatalogueCase(unittest.TestCase):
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
        self.sign_in("staff")

    def add(self, *rows):
        with self.SessionLocal() as db:
            db.add_all(rows)
            db.commit()

    def get_row(self, model, key):
        with self.SessionLocal() as db:
            return db.get(model, key)

    def sign_in(self, role):
        subject = ME if role == "student" else str(uuid4())
        test_app.dependency_overrides[get_current_user] = lambda: {"sub": subject, "role": role}

    def company(self, **fields):
        company_id = uuid4()
        fields.setdefault("company_name", "Acme")
        self.add(Company(company_id=company_id, **fields))
        return company_id

    def position(self, company_id, **fields):
        position_id = uuid4()
        fields.setdefault("position_name", "Developer")
        fields.setdefault("status", "open")
        self.add(Position(position_id=position_id, company_id=company_id, **fields))
        return position_id

    def field(self, name="Web", is_active=True):
        field_id = uuid4()
        self.add(JobField(job_field_id=field_id, name=name, is_active=is_active))
        return field_id


class ReadAccessTests(CatalogueCase):
    def test_advisors_and_mentors_cannot_read_the_lists(self):
        company_id = self.company()
        position_id = self.position(company_id)
        for role in ("advisor", "mentor"):
            self.sign_in(role)
            for path in ("/companies", f"/companies/{company_id}", "/positions", f"/positions/{position_id}"):
                with self.subTest(role=role, path=path):
                    self.assertEqual(self.client.get(path).status_code, 403)


class CompanyWriteTests(CatalogueCase):
    def create(self, **body):
        return self.client.post("/companies", json={"company_name": "New Co", **body})

    def test_status_reason_and_landing_flag_are_saved_and_returned(self):
        response = self.create(status="paused", status_reason="  Next year ", show_on_landing=True)
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual((body["status"], body["status_reason"], body["show_on_landing"]), ("paused", "Next year", True))

    def test_pausing_or_blocking_needs_a_reason(self):
        for body in ({"status": "paused"}, {"status": "blocked", "status_reason": "   "}):
            with self.subTest(body=body):
                self.assertEqual(self.create(**body).status_code, 422)
        with self.SessionLocal() as db:
            self.assertEqual(db.query(Company).count(), 0)

    def test_an_update_cannot_leave_a_stopped_company_without_a_reason(self):
        company_id = self.company()
        response = self.client.put(f"/companies/{company_id}", json={"status": "blocked"})
        self.assertEqual(response.status_code, 422, response.text)
        self.assertEqual(self.get_row(Company, company_id).status, "active")

        stopped = self.company(status="paused", status_reason="Full")
        response = self.client.put(f"/companies/{stopped}", json={"status_reason": ""})
        self.assertEqual(response.status_code, 422, response.text)
        response = self.client.put(f"/companies/{stopped}", json={"phone": "02"})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["status_reason"], "Full")

    def test_going_back_to_active_drops_the_reason(self):
        company_id = self.company(status="blocked", status_reason="Unpaid")
        response = self.client.put(f"/companies/{company_id}", json={"status": "active"})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertIsNone(self.get_row(Company, company_id).status_reason)

    def test_a_name_or_status_cannot_be_emptied(self):
        company_id = self.company()
        for body in ({"company_name": None}, {"company_name": "  "}, {"status": None}, {"status": "gone"}):
            with self.subTest(body=body):
                self.assertEqual(self.client.put(f"/companies/{company_id}", json=body).status_code, 422)
        self.assertEqual(self.client.post("/companies", json={"company_name": " "}).status_code, 422)

    def test_a_change_of_status_is_audited(self):
        company_id = self.company()
        self.client.put(f"/companies/{company_id}", json={"phone": "02"})
        self.client.put(f"/companies/{company_id}", json={"status": "paused", "status_reason": "Full"})
        with self.SessionLocal() as db:
            rows = db.query(AuditLog).all()
        self.assertEqual([(r.action_code, r.target_id) for r in rows], [("company.status", str(company_id))])
        self.assertEqual(rows[0].details, {"old": "active", "new": "paused", "reason": "Full"})

    def test_a_removed_company_comes_back_with_its_positions_still_closed(self):
        company_id = self.company(status="paused", status_reason="Full")
        position_id = self.position(company_id)
        self.client.delete(f"/companies/{company_id}")

        response = self.client.put(f"/companies/{company_id}", json={"is_active": True})

        self.assertEqual(response.status_code, 200, response.text)
        company = self.get_row(Company, company_id)
        self.assertEqual((company.is_active, company.status, company.status_reason), (True, "paused", "Full"))
        self.assertEqual(self.get_row(Position, position_id).status, "closed")
        with self.SessionLocal() as db:
            rows = db.query(AuditLog).all()
        self.assertEqual([(r.action_code, r.target_id) for r in rows], [("company.restore", str(company_id))])


PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 16
JPEG = b"\xff\xd8\xff" + b"0" * 16
STORED = "https://files.example.com/logos/x"


class CompanyLogoTests(CatalogueCase):
    def send(self, company_id, name="logo.png", content=PNG, content_type="image/png", url=STORED):
        with patch.object(company, "upload_logo", return_value=url) as upload:
            response = self.client.post(f"/companies/{company_id}/logo", files={"file": (name, content, content_type)})
        return response, upload

    def test_a_png_or_jpeg_is_stored_under_the_company_and_its_address_saved(self):
        company_id = self.company()
        for name, content, content_type in (("a.PNG", PNG, "image/png"), ("b.jpeg", JPEG, "image/jpeg")):
            with self.subTest(name=name):
                response, upload = self.send(company_id, name, content, content_type)
                self.assertEqual(response.status_code, 200, response.text)
                upload.assert_called_once_with(str(company_id), content, content_type)
                saved = self.get_row(Company, company_id).logo_url
                # The query string changes on each upload so no cache keeps the old picture.
                self.assertTrue(saved.startswith(f"{STORED}?v="), saved)
                self.assertEqual(response.json()["logo_url"], saved)

    def test_anything_else_is_refused_and_not_stored(self):
        company_id = self.company()
        cases = {
            "not a picture inside": ("logo.png", b"%PDF-1.7", "image/png"),
            "wrong ending": ("logo.gif", PNG, "image/png"),
            "wrong type": ("logo.png", PNG, "image/svg+xml"),
            "type and content differ": ("logo.jpg", PNG, "image/jpeg"),
            "empty": ("logo.png", b"", "image/png"),
            "over 2 MB": ("logo.png", PNG + b"0" * (2 * 1024 * 1024), "image/png"),
        }
        for label, (name, content, content_type) in cases.items():
            with self.subTest(label):
                response, upload = self.send(company_id, name, content, content_type)
                self.assertEqual(response.status_code, 422, response.text)
                upload.assert_not_called()
        self.assertIsNone(self.get_row(Company, company_id).logo_url)

    def test_only_staff_and_only_for_a_company_that_exists(self):
        company_id = self.company()
        self.assertEqual(self.send(uuid4())[0].status_code, 404)
        for role in ("student", "advisor", "mentor", "admin"):
            self.sign_in(role)
            with self.subTest(role=role):
                response, upload = self.send(company_id)
                self.assertEqual(response.status_code, 403)
                upload.assert_not_called()

    def test_a_storage_failure_keeps_the_old_logo(self):
        company_id = self.company(logo_url="https://old.example.com/a.png")
        with patch.object(company, "upload_logo", side_effect=RuntimeError("down")):
            response = self.client.post(f"/companies/{company_id}/logo", files={"file": ("a.png", PNG, "image/png")})
        self.assertEqual(response.status_code, 502, response.text)
        self.assertEqual(self.get_row(Company, company_id).logo_url, "https://old.example.com/a.png")

    def test_the_address_cannot_be_typed_in(self):
        created = self.client.post("/companies", json={"company_name": "New Co", "logo_url": "https://evil.example/x.png"})
        self.assertIsNone(created.json()["logo_url"])
        company_id = self.company(logo_url="https://old.example.com/a.png")
        self.client.put(f"/companies/{company_id}", json={"logo_url": "https://evil.example/x.png"})
        self.assertEqual(self.get_row(Company, company_id).logo_url, "https://old.example.com/a.png")


class PositionWriteTests(CatalogueCase):
    def setUp(self):
        super().setUp()
        self.company_id = self.company()

    def create(self, **body):
        return self.client.post(
            "/positions",
            json={"company_id": str(self.company_id), "position_name": "Developer", "capacity": 1, **body},
        )

    def patch(self, position_id, **body):
        return self.client.patch(f"/positions/{position_id}", json=body)

    def test_the_number_of_places_is_required_and_cannot_be_emptied(self):
        missing = self.client.post(
            "/positions", json={"company_id": str(self.company_id), "position_name": "Developer"}
        )
        self.assertEqual(missing.status_code, 422, missing.text)
        position_id = self.create().json()["position_id"]
        for value in (None, 0):
            with self.subTest(capacity=value):
                self.assertEqual(self.patch(position_id, capacity=value).status_code, 422)

    def test_job_field_skills_and_closing_day_are_saved_and_returned(self):
        field_id = self.field()
        response = self.create(job_field_id=str(field_id), required_skills="React", application_deadline="2027-01-31")
        self.assertEqual(response.status_code, 201, response.text)
        body = response.json()
        self.assertEqual(
            (body["job_field_id"], body["required_skills"], body["application_deadline"]),
            (str(field_id), "React", "2027-01-31"),
        )

    def test_the_job_field_must_be_one_in_use(self):
        off = self.field("Old", is_active=False)
        for field_id in (off, uuid4()):
            self.assertEqual(self.create(job_field_id=str(field_id)).status_code, 422)
        position_id = self.position(self.company_id, job_field_id=off)
        response = self.patch(position_id, job_field_id=str(off), position_name="Renamed")
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.patch(position_id, job_field_id=None).status_code, 200)
        self.assertEqual(self.patch(position_id, job_field_id=str(off)).status_code, 422)

    def test_the_end_day_cannot_come_before_the_start_day(self):
        self.assertEqual(self.create(start_date="2027-05-01", end_date="2027-01-01").status_code, 422)
        position_id = self.create(start_date="2027-01-01", end_date="2027-05-01").json()["position_id"]
        self.assertEqual(self.patch(position_id, end_date="2026-12-01").status_code, 422)

    def test_only_open_and_closed_exist_and_names_stay_filled(self):
        self.assertEqual(self.create(status="filled").status_code, 422)
        self.assertEqual(self.create(position_name="  ").status_code, 422)
        position_id = self.position(self.company_id)
        for body in ({"position_name": None}, {"status": None}, {"company_id": None}, {"status": "full"}):
            with self.subTest(body=body):
                self.assertEqual(self.patch(position_id, **body).status_code, 422)

    def test_staff_see_how_many_places_are_taken_and_students_do_not(self):
        position_id = self.position(self.company_id, capacity=2)
        self.add(
            Student(id=1, student_id=ME, email="s@email.kmutnb.ac.th", academic_year_id=uuid4(),
                    first_name="ก", last_name="ข"),
            Internship(application_id=uuid4(), student_id=1, position_id=position_id, status="placed"),
        )
        listed = self.client.get("/positions").json()
        self.assertEqual([p["taken"] for p in listed], [1])
        self.assertEqual(self.client.get(f"/positions/{position_id}").json()["taken"], 1)
        self.sign_in("student")
        self.assertEqual([p["taken"] for p in self.client.get("/positions").json()], [None])


class JobFieldTests(CatalogueCase):
    def test_staff_add_rename_and_switch_off_job_fields(self):
        response = self.client.post("/job-fields", json={"name": "  Web  "})
        self.assertEqual(response.status_code, 201, response.text)
        field_id = response.json()["job_field_id"]
        self.assertEqual(response.json()["name"], "Web")
        response = self.client.patch(f"/job-fields/{field_id}", json={"name": "Data", "is_active": False})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(
            self.client.get("/job-fields").json(), [{"job_field_id": field_id, "name": "Data", "is_active": False}]
        )

    def test_a_name_is_used_once_in_any_letter_case(self):
        self.field("Web")
        other = self.field("Data")
        self.assertEqual(self.client.post("/job-fields", json={"name": "web"}).status_code, 409)
        self.assertEqual(self.client.patch(f"/job-fields/{other}", json={"name": "WEB"}).status_code, 409)
        self.assertEqual(self.client.patch(f"/job-fields/{other}", json={"name": "DATA"}).status_code, 200)

    def test_bad_names_and_unknown_ids(self):
        for name in ("", "   ", "x" * 101, None):
            with self.subTest(name=name):
                self.assertEqual(self.client.post("/job-fields", json={"name": name}).status_code, 422)
        self.assertEqual(self.client.patch(f"/job-fields/{uuid4()}", json={"name": "A"}).status_code, 404)

    def test_only_staff_and_nothing_is_deleted(self):
        field_id = self.field()
        self.assertEqual(self.client.delete(f"/job-fields/{field_id}").status_code, 405)
        for role in ("student", "advisor", "mentor", "admin"):
            self.sign_in(role)
            with self.subTest(role=role):
                self.assertEqual(self.client.get("/job-fields").status_code, 403)
                self.assertEqual(self.client.post("/job-fields", json={"name": "A"}).status_code, 403)


if __name__ == "__main__":
    unittest.main()
