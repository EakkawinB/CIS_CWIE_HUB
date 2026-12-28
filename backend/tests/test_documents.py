"""Module 5a-5b: document types, student uploads, staff review (R12, R38).

Offline: SQLite in memory, sign-in overridden, Storage replaced by a recorder.
"""

import io
import unittest
import zipfile
from datetime import datetime, timezone
from unittest.mock import patch
from uuid import uuid4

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
from app.models.application import StudentApplication  # noqa: E402
from app.models.audit_log import AuditLog  # noqa: E402
from app.models.company import Company  # noqa: E402
from app.models.document import Document  # noqa: E402
from app.models.internship import Internship  # noqa: E402
from app.models.position import Position  # noqa: E402
from app.models.staff import Staff  # noqa: E402
from app.models.student import Student  # noqa: E402
from app.models.student_document import StudentDocument  # noqa: E402
from app.models.user import User  # noqa: E402
from app.routers import application as application_router  # noqa: E402
from app.routers import staff_application as staff_application_router  # noqa: E402
from app.routers import student_document as document_router  # noqa: E402
from app.services import student_document_service as service  # noqa: E402

test_app = FastAPI()
test_app.include_router(document_router.router)
test_app.include_router(application_router.router)
test_app.include_router(staff_application_router.router)

ME = "6504062630001"
OTHER = "6504062630002"
STAFF_USER = uuid4()
PDF = b"%PDF-1.4 letter"
MB = 1024 * 1024
DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def office(folder: str) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("[Content_Types].xml", "<x/>")
        archive.writestr(f"{folder}/main.xml", "<x/>")
    return buffer.getvalue()


class DocumentTestCase(unittest.TestCase):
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

        self.stored, self.deleted, self.copied = {}, [], []
        for name, fake in (
            ("upload_file", lambda path, content, content_type, upsert=True: self.stored.update({path: content_type})),
            ("delete_file", self.deleted.append),
            ("copy_file", lambda source, destination: self.copied.append((source, destination))),
            ("create_signed_download_url", lambda path, expires_in_seconds=60: f"https://signed.example/{path}"),
        ):
            patcher = patch.object(service, name, fake)
            patcher.start()
            self.addCleanup(patcher.stop)

        now = datetime.now(timezone.utc)
        self.year = uuid4()
        self.add(AcademicYear(year_id=self.year, year_be=2569, year_ce=2026, semester=1, is_current=True,
                              created_at=now, updated_at=now))
        self.add(User(user_id=STAFF_USER, email="staff@kmutnb.ac.th", role="staff"))
        self.add(Staff(staff_id=uuid4(), user_id=STAFF_USER, first_name="ฝ่าย", last_name="สหกิจ"))
        for row_id, code, first in ((1, ME, "ภูมิ"), (2, OTHER, "ชูใจ")):
            self.add(Student(id=row_id, student_id=code, email=f"s{code}@email.kmutnb.ac.th",
                             academic_year_id=self.year, first_name=first, last_name="ทดสอบ",
                             eligibility_status="approved"))

    # -- helpers ---------------------------------------------------------

    def add(self, *rows):
        with self.SessionLocal() as db:
            db.add_all(rows)
            db.commit()

    def rows(self, model):
        with self.SessionLocal() as db:
            return db.query(model).all()

    def as_student(self, code=ME):
        test_app.dependency_overrides[get_current_user] = lambda: {"sub": code, "role": "student"}

    def as_staff(self):
        test_app.dependency_overrides[get_current_user] = lambda: {"sub": str(STAFF_USER), "role": "staff",
                                                                  "user_id": str(STAFF_USER)}

    def assertRefused(self, response, code, status=409):
        self.assertEqual(response.status_code, status, response.text)
        detail = response.json()["detail"]
        self.assertEqual(detail["code"] if isinstance(detail, dict) else detail, code, response.text)

    def new_type(self, name="หนังสือส่งตัว", **body):
        self.as_staff()
        return self.client.post("/staffs/document-types", json={"name": name, "is_required": True, **body})

    def type_id(self, name="หนังสือส่งตัว", **body):
        response = self.new_type(name, **body)
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()["document_type_id"]

    def change_type(self, type_id, **body):
        self.as_staff()
        response = self.client.patch(f"/staffs/document-types/{type_id}", json=body)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def upload(self, type_id, content=PDF, name="letter.pdf", kind="application/pdf", code=ME):
        self.as_student(code)
        return self.client.post(f"/me/documents/{type_id}", files={"file": (name, content, kind)})

    def uploaded(self, type_id, **kwargs):
        response = self.upload(type_id, **kwargs)
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()["document"]

    def mine(self, code=ME):
        self.as_student(code)
        response = self.client.get("/me/documents")
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def queue(self, status="submitted"):
        self.as_staff()
        response = self.client.get("/staffs/student-documents", params={"status": status})
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def decide(self, document, action, **body):
        self.as_staff()
        body.setdefault("uploaded_at", document["uploaded_at"])
        return self.client.post(f"/staffs/student-documents/{document['document_id']}/{action}", json=body)

    def place(self, student=1, status="placed"):
        company_id, position_id, application_id = uuid4(), uuid4(), uuid4()
        self.add(Company(company_id=company_id, company_name=f"Acme {company_id}"))
        self.add(Position(position_id=position_id, company_id=company_id, position_name="Dev"))
        self.add(StudentApplication(application_id=application_id, student_id=student, position_id=position_id,
                                    status="confirmed"))
        closing = {"closed_at": datetime.now(timezone.utc), "closed_by_staff_id": uuid4(),
                   "cancel_reason": "x"} if status == "cancelled" else {}
        self.add(Internship(internship_id=uuid4(), application_id=application_id, student_id=student,
                            position_id=position_id, status=status, **closing))


class DocumentTypeTests(DocumentTestCase):
    def test_staff_add_change_and_list_types(self):
        type_id = self.type_id(description="จากภาควิชา")
        changed = self.change_type(type_id, name="แบบตอบรับ", is_required=False, is_active=False)
        self.assertEqual((changed["name"], changed["is_required"], changed["is_active"]), ("แบบตอบรับ", False, False))
        self.as_staff()
        self.assertEqual([t["document_type_id"] for t in self.client.get("/staffs/document-types").json()], [type_id])
        self.assertIn("document_type.create", [a.action_code for a in self.rows(AuditLog)])

    def test_a_name_is_taken_in_any_letter_case(self):
        self.type_id("Referral")
        self.assertRefused(self.new_type("REFERRAL"), "name_taken")

    def test_a_template_kind_is_never_required(self):
        self.assertRefused(self.new_type("Timesheet", kind="template"), "template_not_required", 422)
        type_id = self.type_id("Timesheet", kind="template", is_required=False)
        self.as_staff()
        self.assertRefused(self.client.patch(f"/staffs/document-types/{type_id}", json={"is_required": True}),
                           "template_not_required", 422)

    def test_only_staff_manage_types(self):
        self.as_student()
        self.assertEqual(self.client.get("/staffs/document-types").status_code, 403)
        self.assertEqual(self.client.post("/staffs/document-types", json={"name": "x"}).status_code, 403)

    def test_a_template_file_is_stored_and_replaced_and_removed(self):
        type_id = self.type_id()
        url = f"/staffs/document-types/{type_id}/template"
        self.as_staff()
        for name, content, kind in (
            ("a.pdf", PDF, "application/pdf"),
            ("แบบฟอร์ม.docx", office("word"), DOCX),
            ("sheet.xlsx", office("xl"), XLSX),
        ):
            with self.subTest(name):
                response = self.client.post(url, files={"file": (name, content, kind)})
                self.assertEqual(response.status_code, 200, response.text)
                self.assertEqual(response.json()["template_name"], name)
        self.assertEqual(len(self.stored), 3)
        self.assertEqual(len(self.deleted), 2)
        self.as_student()
        link = self.client.get(f"/me/document-types/{type_id}/template")
        self.assertIn("document-templates/", link.json()["download_url"])
        self.as_staff()
        self.assertIsNone(self.client.delete(url).json()["template_name"])
        self.assertEqual(len(self.deleted), 3)
        self.as_student()
        self.assertEqual(self.client.get(f"/me/document-types/{type_id}/template").status_code, 404)

    def test_a_template_must_be_what_it_says(self):
        url = f"/staffs/document-types/{self.type_id()}/template"
        self.as_staff()
        for name, content, kind in (
            ("a.docx", office("xl"), DOCX),
            ("a.docx", b"PK\x03\x04 not a zip", DOCX),
            ("a.xlsx", PDF, XLSX),
            ("a.png", b"\x89PNG\r\n\x1a\n", "image/png"),
            ("a.pdf", b"%PDF-" + b"x" * (10 * MB), "application/pdf"),
        ):
            with self.subTest(name=name, size=len(content)):
                self.assertRefused(self.client.post(url, files={"file": (name, content, kind)}), "file", 422)
        self.assertEqual(self.stored, {})

    def test_students_see_only_types_in_use(self):
        self.type_id("In use")
        off = self.type_id("Off")
        self.change_type(off, is_active=False)
        self.assertEqual([i["name"] for i in self.mine()["items"]], ["In use"])


class UploadTests(DocumentTestCase):
    def test_an_upload_waits_for_review(self):
        type_id = self.type_id()
        self.assertEqual(self.mine()["missing_required"], 1)
        document = self.uploaded(type_id)
        self.assertEqual(document["status"], "submitted")
        self.assertNotIn("file_path", document)
        [path] = self.stored
        self.assertTrue(path.startswith(f"student-documents/1/{type_id}/"), path)
        self.assertEqual(self.mine()["missing_required"], 1)
        [row] = self.rows(StudentDocument)
        self.assertEqual(row.academic_year_id, self.year)

    def test_the_file_must_be_what_it_says_and_within_the_limit(self):
        type_id = self.type_id()
        for name, content, kind in (
            ("a.pdf", b"not a pdf", "application/pdf"),
            ("a.png", PDF, "application/pdf"),
            ("a.docx", office("word"), DOCX),
            ("a.pdf", b"%PDF-" + b"x" * (10 * MB - 4), "application/pdf"),
        ):
            with self.subTest(name=name, size=len(content)):
                self.assertRefused(self.upload(type_id, content, name, kind), "file", 422)
        self.assertEqual(self.stored, {})
        big = b"\xff\xd8\xff" + b"x" * (9 * MB)
        self.assertEqual(self.upload(type_id, big, "PHOTO.JPG", "image/jpeg").status_code, 201)

    def test_nothing_to_upload_for_a_template_or_a_type_switched_off(self):
        template = self.type_id("Timesheet", kind="template", is_required=False)
        off = self.type_id("Off")
        self.change_type(off, is_active=False)
        for type_id in (template, off, str(uuid4())):
            self.assertEqual(self.upload(type_id).status_code, 404)

    def test_a_new_file_replaces_the_old_one(self):
        type_id = self.type_id()
        self.uploaded(type_id)
        [first] = self.stored
        self.uploaded(type_id)
        self.assertEqual(len(self.rows(StudentDocument)), 1)
        self.assertEqual(self.deleted, [first])

    def test_a_save_that_fails_leaves_no_new_file(self):
        type_id = self.type_id()
        with patch.object(service, "_save_upload", side_effect=RuntimeError("database gone")):
            with self.assertRaises(RuntimeError):
                self.upload(type_id)
        self.assertEqual(self.deleted, list(self.stored))

    def test_a_storage_failure_saves_nothing(self):
        type_id = self.type_id()
        with patch.object(service, "upload_file", side_effect=OSError("down")):
            self.assertEqual(self.upload(type_id).status_code, 502)
        self.assertEqual(self.rows(StudentDocument), [])

    def test_an_approved_file_cannot_be_replaced_by_the_student(self):
        type_id = self.type_id()
        document = self.uploaded(type_id)
        self.assertEqual(self.decide(document, "approve").status_code, 200)
        self.assertRefused(self.upload(type_id), "approved")
        self.assertEqual(len(self.stored), 1)

    def test_each_student_reads_only_their_own_file(self):
        document = self.uploaded(self.type_id())
        url = f"/me/documents/{document['document_id']}/download"
        self.as_student()
        self.assertIn("student-documents/1/", self.client.get(url).json()["download_url"])
        self.as_student(OTHER)
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertIsNone(self.mine(OTHER)["items"][0]["document"])


class ReviewTests(DocumentTestCase):
    def test_the_queue_is_oldest_first_and_names_the_student(self):
        type_id = self.type_id()
        self.uploaded(type_id)
        self.uploaded(type_id, code=OTHER)
        self.assertEqual([(r["student_code"], r["type_name"]) for r in self.queue()],
                         [(ME, "หนังสือส่งตัว"), (OTHER, "หนังสือส่งตัว")])
        self.change_type(type_id, is_active=False)
        self.assertEqual(len(self.queue()), 2)
        self.as_staff()
        link = self.client.get(f"/staffs/student-documents/{self.queue()[0]['document_id']}/download")
        self.assertIn("student-documents/1/", link.json()["download_url"])

    def test_approving_counts_the_document_and_is_recorded(self):
        type_id = self.type_id()
        document = self.uploaded(type_id)
        response = self.decide(document, "approve")
        self.assertEqual(response.json()["status"], "approved", response.text)
        self.assertEqual(self.mine()["missing_required"], 0)
        self.assertEqual(self.queue(), [])
        self.assertEqual([r["status"] for r in self.queue("approved")], ["approved"])
        self.assertIn("document.approve", [a.action_code for a in self.rows(AuditLog)])

    def test_sending_back_needs_a_reason_and_the_student_sees_it(self):
        type_id = self.type_id()
        document = self.uploaded(type_id)
        self.assertEqual(self.decide(document, "reject", reason="  ").status_code, 422)
        self.assertEqual(self.decide(document, "reject", reason="ลายเซ็นไม่ครบ").status_code, 200)
        seen = self.mine()["items"][0]["document"]
        self.assertEqual((seen["status"], seen["review_comment"]), ("rejected", "ลายเซ็นไม่ครบ"))
        again = self.uploaded(type_id)
        self.assertEqual((again["status"], again["review_comment"], again["reviewed_at"]), ("submitted", None, None))

    def test_two_decisions_on_one_document_one_wins(self):
        document = self.uploaded(self.type_id())
        self.decide(document, "reject", reason="ไม่ชัด")
        self.assertRefused(self.decide(document, "approve"), "wrong_status")

    def test_a_file_replaced_while_staff_read_it_is_not_decided(self):
        type_id = self.type_id()
        seen = self.uploaded(type_id)
        self.uploaded(type_id)
        self.assertRefused(self.decide(seen, "approve"), "changed")

    def test_an_approval_can_be_undone_only_before_the_student_confirms(self):
        document = self.uploaded(self.type_id())
        self.decide(document, "approve")
        self.place(status="cancelled")
        self.assertEqual(self.decide(document, "reject", reason="บริษัทใหม่").status_code, 200)

        other = self.uploaded(self.type_id("สอง"))
        self.decide(other, "approve")
        self.place()
        self.assertRefused(self.decide(other, "reject", reason="ผิด"), "confirmed")
        self.assertEqual([r["can_undo"] for r in self.queue("approved")], [False])

    def test_a_new_required_type_is_not_asked_of_a_placed_student(self):
        self.place(status="cancelled")
        self.type_id()
        self.assertEqual(self.mine()["missing_required"], 1)
        self.place()
        self.type_id("ใหม่")
        self.assertEqual(self.mine()["missing_required"], 0)

    def test_only_staff_review(self):
        document = self.uploaded(self.type_id())
        self.as_student()
        self.assertEqual(self.client.get("/staffs/student-documents").status_code, 403)
        self.assertEqual(
            self.client.post(f"/staffs/student-documents/{document['document_id']}/approve",
                             json={"uploaded_at": document["uploaded_at"]}).status_code, 403)


class ResumeTests(DocumentTestCase):
    """R12: each application keeps its own copy, so a later profile change leaves it alone."""

    PDF = b"%PDF-1.4 cv\n%%EOF"
    PROFILE = "students/1/resumes/a.pdf"

    def setUp(self):
        super().setUp()
        company_id = uuid4()
        self.position = uuid4()
        self.add(Company(company_id=company_id, company_name="Acme"))
        self.add(Position(position_id=self.position, company_id=company_id, position_name="Dev",
                          capacity=2, status="open"))

    def profile_resume(self):
        self.add(Document(student_id=1, document_type="resume", file_url=self.PROFILE, status="submitted"))

    def apply(self, **body):
        self.as_student()
        return self.client.post("/applications", json={"position_id": str(self.position), **body})

    def apply_with(self, content=PDF, name="cv.pdf", kind="application/pdf"):
        self.as_student()
        return self.client.post("/applications/with-resume", data={"position_id": str(self.position)},
                                files={"file": (name, content, kind)})

    def applications(self):
        return self.rows(StudentApplication)

    def test_applying_without_a_resume_still_works(self):
        response = self.apply()
        self.assertEqual(response.status_code, 201, response.text)
        self.assertFalse(response.json()["has_resume"])
        self.assertEqual((self.copied, self.stored), ([], {}))

    def test_the_profile_resume_is_copied_for_the_application(self):
        self.profile_resume()
        response = self.apply(use_profile_resume=True)
        self.assertEqual(response.status_code, 201, response.text)
        body = response.json()
        self.assertTrue(body["has_resume"])
        self.assertNotIn("resume_path", body)
        self.assertEqual(self.copied, [(self.PROFILE, f"applications/{body['application_id']}/resume.pdf")])

    def test_asking_for_a_profile_resume_that_is_not_there(self):
        self.assertRefused(self.apply(use_profile_resume=True), "no_resume")
        self.assertEqual(self.applications(), [])

    def test_a_file_of_its_own_is_stored_with_the_application(self):
        response = self.apply_with()
        self.assertEqual(response.status_code, 201, response.text)
        self.assertTrue(response.json()["has_resume"])
        self.assertEqual(list(self.stored), [f"applications/{response.json()['application_id']}/resume.pdf"])

    def test_only_a_pdf_within_ten_megabytes(self):
        for name, content, kind in (
            ("cv.png", self.PDF, "application/pdf"),
            ("cv.pdf", b"not a pdf %%EOF", "application/pdf"),
            ("cv.pdf", b"%PDF-" + b"x" * (10 * MB) + b"%%EOF", "application/pdf"),
        ):
            with self.subTest(name=name, size=len(content)):
                response = self.apply_with(content, name, kind)
                self.assertEqual(response.status_code, 400)
                # A code and a sentence, so the apply dialog can say what was wrong.
                self.assertEqual(response.json()["detail"]["code"], "file")
                self.assertTrue(response.json()["detail"]["message"])
        self.assertEqual((self.applications(), self.stored), ([], {}))
        self.assertEqual(self.apply_with(b"%PDF-" + b"x" * (6 * MB) + b"%%EOF").status_code, 201)

    def test_a_file_that_cannot_be_kept_stops_the_application(self):
        self.profile_resume()
        with patch.object(service, "copy_file", side_effect=OSError("down")):
            self.assertEqual(self.apply(use_profile_resume=True).status_code, 502)
        with patch.object(service, "upload_file", side_effect=OSError("down")):
            self.assertEqual(self.apply_with().status_code, 502)
        self.assertEqual(self.applications(), [])

    def test_a_refused_application_keeps_no_file(self):
        self.assertEqual(self.apply().status_code, 201)
        self.assertRefused(self.apply_with(), "already_open")
        self.assertEqual(self.stored, {})

    def test_the_owner_and_staff_open_it_and_nobody_else(self):
        application_id = self.apply_with().json()["application_id"]
        mine = f"/applications/{application_id}/resume"
        theirs = f"/staffs/applications/{application_id}/resume"
        self.as_student()
        self.assertIn(application_id, self.client.get(mine).json()["download_url"])
        self.assertEqual(self.client.get(theirs).status_code, 403)
        self.as_student(OTHER)
        self.assertEqual(self.client.get(mine).status_code, 404)
        self.as_staff()
        self.assertIn(application_id, self.client.get(theirs).json()["download_url"])

    def test_an_application_without_a_resume_has_nothing_to_open(self):
        application_id = self.apply().json()["application_id"]
        self.assertEqual(self.client.get(f"/applications/{application_id}/resume").status_code, 404)


if __name__ == "__main__":
    unittest.main()
