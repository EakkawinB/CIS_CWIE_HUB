"""Offline tests for self-registration and staff review.

Uses the same in-memory SQLite + TestClient pattern as the application tests:
no PostgreSQL, Supabase Storage, Redis or network access. Storage calls are
mocked, so nothing is uploaded or signed for real.
"""

import os
import unittest
from unittest.mock import AsyncMock, patch
from uuid import UUID, uuid4

os.environ["PYTHONDONTWRITEBYTECODE"] = "1"

import app.database as database_module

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


from app import models  # noqa: E402,F401
from app.core.rate_limit import RedisFixedWindowLimiter  # noqa: E402
from app.core.security import create_access_token  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.models.audit_log import AuditLog  # noqa: E402
from app.models.registration import RegistrationRequest  # noqa: E402
from app.models.staff import Staff  # noqa: E402
from app.models.student import Student  # noqa: E402

# The committed schema has no year-scoped students. In the user's tree the
# column/table may exist, so fixtures adapt via metadata instead of importing
# the uncommitted academic_year module.
STUDENT_HAS_ACADEMIC_YEAR = "academic_year_id" in Student.__table__.columns
ACADEMIC_YEAR_TABLE = Base.metadata.tables.get("academic_years")
ACADEMIC_YEAR_ENABLED = (
    STUDENT_HAS_ACADEMIC_YEAR and ACADEMIC_YEAR_TABLE is not None
)
STUDENT_YEAR_KWARGS = (
    {"academic_year_id": UUID("c0000000-0000-4000-8000-000000000003")}
    if STUDENT_HAS_ACADEMIC_YEAR
    else {}
)
from app.models.user import User  # noqa: E402
from app.routers import registration as registration_router  # noqa: E402
from tests.fake_redis import FakeRedis  # noqa: E402
from app.routers import staff_registration as staff_registration_router  # noqa: E402
from app.routers.auth import _lookup_role  # noqa: E402

test_app = FastAPI()
test_app.include_router(registration_router.router)
test_app.include_router(staff_registration_router.router)

ACADEMIC_YEAR_ID = UUID("c0000000-0000-4000-8000-000000000003")
STAFF_ID = UUID("b0000000-0000-4000-8000-000000000002")
STAFF_EMAIL = "staff@example.com"
from app.config import settings

UPLOAD_TARGET = "app.services.registration_service.upload_file"
DELETE_TARGET = "app.services.registration_service.delete_file"
SIGN_TARGET = "app.services.registration_service.create_signed_download_url"
PDF_BYTES = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF"


class RegistrationFlowTests(unittest.TestCase):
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
        # Off in production until module 3; these tests exercise the flow itself.
        self.enabled_patcher = patch.object(
            settings, "PUBLIC_REGISTRATION_ENABLED", True
        )
        self.enabled_patcher.start()
        self.addCleanup(self.enabled_patcher.stop)
        self.client = TestClient(test_app)
        self.addCleanup(test_app.dependency_overrides.pop, get_db, None)
        self.addCleanup(self.engine.dispose)
        self.fake_redis = FakeRedis()
        self.redis_patcher = patch(
            "app.core.rate_limit.get_redis",
            new=AsyncMock(return_value=self.fake_redis),
        )
        self.redis_patcher.start()
        self.addCleanup(self.redis_patcher.stop)
        self.delete_patcher = patch(DELETE_TARGET)
        self.delete_mock = self.delete_patcher.start()
        self.addCleanup(self.delete_patcher.stop)
        self._seed()

    def _seed(self):
        db = self.SessionLocal()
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
        staff_user = User(
            user_id=uuid4(),
            email=STAFF_EMAIL,
            role="staff",
            is_active=True,
        )
        staff = Staff(
            staff_id=STAFF_ID,
            user_id=staff_user.user_id,
            first_name="Test",
            last_name="Staff",
        )
        taken = User(
            user_id=uuid4(),
            email="taken@example.com",
            role="student",
            is_active=True,
        )
        passing = Student(
            id=1,
            student_id="65010001",
            email="student1@example.com",
            first_name="Test",
            last_name="Student",
            gpax=3.2,
            **STUDENT_YEAR_KWARGS,
        )
        low_gpax = Student(
            id=2,
            student_id="65010002",
            email="student2@example.com",
            first_name="Low",
            last_name="Gpax",
            gpax=2.0,
            **STUDENT_YEAR_KWARGS,
        )
        no_gpax = Student(
            id=3,
            student_id="65010003",
            email="student3@example.com",
            first_name="No",
            last_name="Gpax",
            gpax=None,
            **STUDENT_YEAR_KWARGS,
        )
        passing_two = Student(
            id=4,
            student_id="65010004",
            email="student4@example.com",
            first_name="Pass",
            last_name="Two",
            gpax=3.5,
            **STUDENT_YEAR_KWARGS,
        )
        passing_three = Student(
            id=5,
            student_id="65010005",
            email="student5@example.com",
            first_name="Pass",
            last_name="Three",
            gpax=3.1,
            **STUDENT_YEAR_KWARGS,
        )
        taken_student = Student(
            id=6,
            student_id="65010006",
            email="taken@example.com",
            first_name="Taken",
            last_name="Email",
            gpax=3.0,
            **STUDENT_YEAR_KWARGS,
        )
        db.add_all(
            [
                taken_student,
                staff_user,
                staff,
                taken,
                passing,
                low_gpax,
                no_gpax,
                passing_two,
                passing_three,
            ]
        )
        db.commit()
        db.close()

    def _headers(self, role, subject):
        token = create_access_token(
            profile_id=str(subject),
            email=f"{role}@example.com",
            role=role,
        )
        return {"Authorization": f"Bearer {token}"}

    def _form(self, student_code="65010001", email=None):
        if email is None:
            # Registration email must match the email on the student record.
            email = f"student{int(student_code[-2:])}@example.com"
        return {
            "student_code": student_code,
            "full_name": "Test Student",
            "email": email,
            "declared_gpax": "3.2",
        }

    def _post(self, data=None, files=None):
        return self.client.post(
            "/registrations",
            data=data or self._form(),
            files=files
            or {"transcript": ("transcript.pdf", PDF_BYTES, "application/pdf")},
        )

    def _create_request(self, data=None, files=None):
        with patch(UPLOAD_TARGET, return_value="stored/path") as upload:
            response = self._post(data, files)
        return response, upload

    # ------------------------------------------------------------------
    # public submission
    # ------------------------------------------------------------------
    def test_disabled_by_default_and_nothing_is_uploaded(self):
        self.assertFalse(
            type(settings).model_fields["PUBLIC_REGISTRATION_ENABLED"].default
        )
        with (
            patch.object(settings, "PUBLIC_REGISTRATION_ENABLED", False),
            patch(UPLOAD_TARGET) as upload,
        ):
            response = self._post()

        self.assertEqual(response.status_code, 404, response.text)
        upload.assert_not_called()

    def test_valid_request_is_accepted_without_token(self):
        response, upload = self._create_request()

        self.assertEqual(response.status_code, 201, response.text)
        body = response.json()
        self.assertEqual(body["status"], "pending")
        self.assertTrue(body["request_id"])

        upload.assert_called_once()
        kwargs = upload.call_args.kwargs
        self.assertTrue(
            kwargs["file_path"].startswith(
                f"registrations/{body['request_id']}/transcript/"
            )
        )
        self.assertEqual(kwargs["content_type"], "application/pdf")
        self.assertFalse(kwargs["upsert"])

        db = self.SessionLocal()
        row = db.query(RegistrationRequest).one()
        self.assertEqual(row.student_code, "65010001")
        self.assertEqual(row.student_row_id, 1)
        self.assertEqual(row.status, "pending")
        db.close()

    def test_gpax_below_threshold_is_forbidden(self):
        response, upload = self._create_request(
            self._form(student_code="65010002")
        )

        self.assertEqual(response.status_code, 403, response.text)
        self.assertEqual(response.json()["detail"], "GPAX ไม่ผ่านเกณฑ์")
        upload.assert_called_once()
        self.delete_mock.assert_called_once()

    def test_null_gpax_is_forbidden(self):
        response, upload = self._create_request(
            self._form(student_code="65010003")
        )

        self.assertEqual(response.status_code, 403, response.text)
        self.assertEqual(
            response.json()["detail"],
            "ไม่พบค่า GPAX ในระบบ กรุณาติดต่อเจ้าหน้าที่",
        )
        upload.assert_called_once()
        self.delete_mock.assert_called_once()

    def test_unknown_student_code_is_404(self):
        response, upload = self._create_request(
            self._form(student_code="99999999", email="missing@example.com")
        )

        self.assertEqual(response.status_code, 404, response.text)
        upload.assert_called_once()
        self.delete_mock.assert_called_once()

    def test_email_not_matching_student_record_is_rejected(self):
        """S4: outsider cannot register someone else's student code."""
        response, upload = self._create_request(
            self._form(email="attacker@example.com")
        )
        self.assertEqual(response.status_code, 404, response.text)
        db = self.SessionLocal()
        self.assertEqual(db.query(RegistrationRequest).count(), 0)
        db.close()
        self.delete_mock.assert_called_once()

    def test_email_match_ignores_case_and_whitespace(self):
        response, _ = self._create_request(
            self._form(email="  Student1@Example.COM ")
        )
        self.assertEqual(response.status_code, 201, response.text)

    def test_unknown_code_and_wrong_email_are_indistinguishable(self):
        """S5: no enumeration of student codes or GPAX via status codes."""
        unknown, _ = self._create_request(
            self._form(student_code="99999999", email="x@example.com")
        )
        wrong_email_low_gpax, _ = self._create_request(
            self._form(student_code="65010002", email="x@example.com")
        )
        self.assertEqual(unknown.status_code, wrong_email_low_gpax.status_code)
        self.assertEqual(unknown.json(), wrong_email_low_gpax.json())

    def test_existing_user_email_is_409(self):
        response, upload = self._create_request(
            self._form(student_code="65010006", email="taken@example.com")
        )

        self.assertEqual(response.status_code, 409, response.text)
        upload.assert_called_once()
        self.delete_mock.assert_called_once()

    def test_pending_email_is_409(self):
        db = self.SessionLocal()
        db.get(Student, 4).email = "student1@example.com"
        db.commit()
        db.close()
        first, _ = self._create_request()
        self.assertEqual(first.status_code, 201, first.text)

        second, upload = self._create_request(
            self._form(student_code="65010004", email="student1@example.com")
        )

        self.assertEqual(second.status_code, 409, second.text)
        self.assertEqual(
            second.json()["detail"],
            "อีเมลนี้มีคำขอลงทะเบียนที่รอดำเนินการอยู่แล้ว",
        )
        upload.assert_called_once()
        self.delete_mock.assert_called_once()

    def test_duplicate_pending_request_is_409(self):
        first, _ = self._create_request()
        self.assertEqual(first.status_code, 201, first.text)

        second, upload = self._create_request(
            self._form()
        )

        self.assertEqual(second.status_code, 409, second.text)
        upload.assert_called_once()
        self.delete_mock.assert_called_once()

    def test_wrong_file_type_is_422(self):
        response, upload = self._create_request(
            files={"transcript": ("notes.txt", b"hello", "text/plain")}
        )

        self.assertEqual(response.status_code, 422, response.text)
        upload.assert_not_called()

    def test_magic_bytes_must_match_file_type(self):
        response, upload = self._create_request(
            files={
                "transcript": (
                    "transcript.pdf",
                    b"definitely not a pdf",
                    "application/pdf",
                )
            }
        )

        self.assertEqual(response.status_code, 422, response.text)
        self.assertEqual(
            response.json()["detail"],
            "ไฟล์ไม่ใช่ PDF/รูปที่ถูกต้อง",
        )
        upload.assert_not_called()

    def test_mismatched_extension_is_422(self):
        response, _ = self._create_request(
            files={"transcript": ("notes.txt", PDF_BYTES, "application/pdf")}
        )

        self.assertEqual(response.status_code, 422, response.text)

    def test_oversized_transcript_is_422(self):
        oversized = b"x" * (5 * 1024 * 1024 + 1)
        response, upload = self._create_request(
            files={"transcript": ("transcript.pdf", oversized, "application/pdf")}
        )

        self.assertEqual(response.status_code, 422, response.text)
        upload.assert_not_called()

    # ------------------------------------------------------------------
    # staff review
    # ------------------------------------------------------------------
    def test_staff_list_returns_transcript_url_and_filters_status(self):
        created, _ = self._create_request()
        request_id = created.json()["request_id"]

        with patch(SIGN_TARGET, return_value="https://signed.example/t.pdf"):
            response = self.client.get(
                "/staffs/registrations",
                headers=self._headers("staff", STAFF_ID),
            )

        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual(len(body), 1)
        self.assertEqual(body[0]["request_id"], request_id)
        self.assertEqual(
            body[0]["transcript_url"], "https://signed.example/t.pdf"
        )
        self.assertEqual(body[0]["recorded_gpax"], 3.2)
        self.assertEqual(body[0]["declared_gpax"], 3.2)

        with patch(SIGN_TARGET, return_value="https://signed.example/t.pdf"):
            approved_only = self.client.get(
                "/staffs/registrations?status=approved",
                headers=self._headers("staff", STAFF_ID),
            )
        self.assertEqual(approved_only.status_code, 200)
        self.assertEqual(approved_only.json(), [])

    def test_rate_limit_returns_429_with_retry_after(self):
        with (
            patch.object(
                registration_router,
                "_IP_LIMITER",
                RedisFixedWindowLimiter(1, 600, "test:ip"),
            ),
            patch.object(
                registration_router,
                "_STUDENT_CODE_LIMITER",
                RedisFixedWindowLimiter(100, 3600, "test:code"),
            ),
        ):
            first, _ = self._create_request()
            self.assertEqual(first.status_code, 201, first.text)

            second, _ = self._create_request(
                self._form()
            )

        self.assertEqual(second.status_code, 429, second.text)
        self.assertEqual(second.headers.get("Retry-After"), "600")

    def test_pagination_keeps_array_and_defaults_to_all(self):
        for code in ("65010001", "65010004", "65010005"):
            created, _ = self._create_request(
                self._form(student_code=code)
            )
            self.assertEqual(created.status_code, 201, created.text)

        headers = self._headers("staff", STAFF_ID)
        with patch(SIGN_TARGET, return_value="https://signed.example/t.pdf"):
            default = self.client.get(
                "/staffs/registrations", headers=headers
            )
            page_one = self.client.get(
                "/staffs/registrations?page=1&page_size=2",
                headers=headers,
            )
            page_two = self.client.get(
                "/staffs/registrations?page=2&page_size=2",
                headers=headers,
            )

        self.assertEqual(default.status_code, 200, default.text)
        self.assertEqual(len(default.json()), 3)
        self.assertEqual(default.headers.get("X-Total-Count"), "3")
        self.assertIsNone(default.headers.get("X-Page"))

        self.assertEqual(page_one.status_code, 200, page_one.text)
        self.assertEqual(len(page_one.json()), 2)
        self.assertEqual(page_one.headers.get("X-Total-Count"), "3")
        self.assertEqual(page_one.headers.get("X-Page"), "1")
        self.assertEqual(page_one.headers.get("X-Page-Size"), "2")

        self.assertEqual(page_two.status_code, 200, page_two.text)
        self.assertEqual(len(page_two.json()), 1)

    def test_advisor_cannot_access_staff_registration_queue(self):
        headers = self._headers("advisor", uuid4())
        listing = self.client.get("/staffs/registrations", headers=headers)
        self.assertEqual(listing.status_code, 403, listing.text)

    def test_approve_creates_student_user_and_links_student_row(self):
        created, _ = self._create_request()
        request_id = created.json()["request_id"]

        response = self.client.post(
            f"/staffs/registrations/{request_id}/approve",
            headers=self._headers("staff", STAFF_ID),
        )

        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual(body["status"], "approved")
        self.assertEqual(body["reviewed_by"], str(STAFF_ID))
        self.assertIsNotNone(body["reviewed_at"])

        db = self.SessionLocal()
        request = db.get(RegistrationRequest, UUID(request_id))
        user = db.get(User, request.user_id)
        student = db.get(Student, 1)
        self.assertIsNotNone(user)
        self.assertEqual(user.email, "student1@example.com")
        self.assertEqual(user.role, "student")
        self.assertTrue(user.is_active)
        self.assertEqual(student.user_id, user.user_id)
        self.assertEqual(request.status, "approved")
        self.assertEqual(db.query(User).filter_by(role="student").count(), 2)
        db.close()

        # The OTP login path resolves the new user through users.role and the
        # student row linked by user_id.
        db = self.SessionLocal()
        # example.com is not a university domain; allow it for this fixture.
        with patch.object(settings, "ALLOWED_EMAIL_DOMAINS", "example.com"):
            resolved = _lookup_role("student1@example.com", db)
        db.close()
        self.assertEqual(resolved, ("student", "65010001"))

    def test_approve_is_not_repeatable(self):
        created, _ = self._create_request()
        request_id = created.json()["request_id"]

        first = self.client.post(
            f"/staffs/registrations/{request_id}/approve",
            headers=self._headers("staff", STAFF_ID),
        )
        self.assertEqual(first.status_code, 200, first.text)

        second = self.client.post(
            f"/staffs/registrations/{request_id}/approve",
            headers=self._headers("staff", STAFF_ID),
        )
        self.assertEqual(second.status_code, 409, second.text)

    def test_reject_sets_note_and_reviewer(self):
        created, _ = self._create_request()
        request_id = created.json()["request_id"]

        response = self.client.post(
            f"/staffs/registrations/{request_id}/reject",
            json={"note": "Transcript is unreadable"},
            headers=self._headers("staff", STAFF_ID),
        )

        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual(body["status"], "rejected")
        self.assertEqual(body["review_note"], "Transcript is unreadable")
        self.assertEqual(body["reviewed_by"], str(STAFF_ID))
        self.assertIsNotNone(body["reviewed_at"])

        approve_after = self.client.post(
            f"/staffs/registrations/{request_id}/approve",
            headers=self._headers("staff", STAFF_ID),
        )
        self.assertEqual(approve_after.status_code, 409, approve_after.text)

    def test_input_cannot_choose_role_or_password(self):
        data = self._form(student_code="65010004")
        data.update({"role": "admin", "password": "chosen-by-client"})
        created, _ = self._create_request(data)
        self.assertEqual(created.status_code, 201, created.text)

        request_id = created.json()["request_id"]
        approved = self.client.post(
            f"/staffs/registrations/{request_id}/approve",
            headers=self._headers("staff", STAFF_ID),
        )
        self.assertEqual(approved.status_code, 200, approved.text)

        db = self.SessionLocal()
        request = db.get(RegistrationRequest, UUID(request_id))
        user = db.get(User, request.user_id)
        self.assertEqual(user.role, "student")
        self.assertEqual(user.status, "active")
        audit_logs = (
            db.query(AuditLog)
            .filter(AuditLog.action_code == "registration.approve")
            .all()
        )
        self.assertEqual(len(audit_logs), 1)
        self.assertEqual(audit_logs[0].target_id, request_id)
        self.assertNotIn("otp", audit_logs[0].details or {})
        db.close()

    def test_approve_missing_request_is_404(self):
        response = self.client.post(
            f"/staffs/registrations/{uuid4()}/approve",
            headers=self._headers("staff", STAFF_ID),
        )
        self.assertEqual(response.status_code, 404, response.text)


if __name__ == "__main__":
    unittest.main()
