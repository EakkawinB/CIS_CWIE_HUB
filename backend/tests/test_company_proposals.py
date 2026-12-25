"""Module 4c: a student proposes a company, department staff decide (R12, R32).

Offline: SQLite in memory, sign-in overridden, Storage replaced by a recorder.
"""

import unittest
from datetime import date, datetime, timezone
from unittest.mock import patch
from uuid import UUID, uuid4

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
from app.models.company_proposal import CompanyProposal  # noqa: E402
from app.models.internship import Internship  # noqa: E402
from app.models.job_field import JobField  # noqa: E402
from app.models.position import Position  # noqa: E402
from app.models.staff import Staff  # noqa: E402
from app.models.student import Student  # noqa: E402
from app.models.user import User  # noqa: E402
from app.routers import application as application_router  # noqa: E402
from app.routers import company as company_router  # noqa: E402
from app.routers import company_proposal as proposal_router  # noqa: E402
from app.services import company_proposal_service  # noqa: E402

test_app = FastAPI()
test_app.include_router(company_router.router)
test_app.include_router(application_router.router)
test_app.include_router(proposal_router.router)

ME = "6504062630001"
OTHER = "6504062630002"
STAFF_USER = uuid4()
PDF = b"%PDF-1.4 proof"
PNG = b"\x89PNG\r\n\x1a\n proof"

FORM = {
    "company_name": "บริษัท ใหม่ จำกัด",
    "address": "1 ถนนพระราม 5",
    "province": "นนทบุรี",
    "website": "https://new.example.com",
    "position_name": "Data Intern",
    "job_description": "ดูแลข้อมูล",
    "contact_name": "คุณสมศรี",
    "contact_email": "hr@new.example.com",
    "contact_phone": "02-000-0000",
    "start_date": "2027-06-01",
    "end_date": "2027-10-01",
}


class ProposalTests(unittest.TestCase):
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

        self.stored, self.deleted = {}, []
        for name, fake in (
            ("upload_file", lambda path, content, content_type, upsert=True: self.stored.update({path: content_type})),
            ("delete_file", self.deleted.append),
            ("create_signed_download_url", lambda path, expires_in_seconds=60: f"https://signed.example/{path}"),
        ):
            patcher = patch.object(company_proposal_service, name, fake)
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

    def propose(self, code=ME, file=None, **changes):
        self.as_student(code)
        data = {**FORM, **changes}
        return self.client.post("/me/company-proposals", data={k: v for k, v in data.items() if v is not None},
                                files={"attachment": file} if file else None)

    def proposal(self, **changes):
        response = self.propose(**changes)
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def approve(self, proposal_id, **body):
        self.as_staff()
        return self.client.post(f"/staffs/company-proposals/{proposal_id}/approve", json=body)

    def reject(self, proposal_id, reason="บริษัทไม่รับนักศึกษา"):
        self.as_staff()
        return self.client.post(f"/staffs/company-proposals/{proposal_id}/reject", json={"reason": reason})

    def code_of(self, response):
        detail = response.json()["detail"]
        return detail["code"] if isinstance(detail, dict) else detail

    def assertRefused(self, response, code, status=409):
        self.assertEqual(response.status_code, status, response.text)
        self.assertEqual(self.code_of(response), code, response.text)

    def company_names(self, code):
        self.as_student(code)
        response = self.client.get("/companies/browse")
        self.assertEqual(response.status_code, 200, response.text)
        return [c["company_name"] for c in response.json()]

    # -- sending ---------------------------------------------------------

    def test_a_student_picks_from_the_job_fields_in_use(self):
        self.add(JobField(job_field_id=uuid4(), name="Data"), JobField(job_field_id=uuid4(), name="Old", is_active=False))
        self.as_student()
        response = self.client.get("/me/company-proposals/job-fields")
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual([f["name"] for f in response.json()], ["Data"])

    def test_a_proposal_waits_for_staff(self):
        made = self.proposal()
        self.assertEqual(made["status"], "pending")
        self.assertFalse(made["has_attachment"])
        self.assertNotIn("attachment_path", made)
        self.as_student()
        self.assertEqual([p["proposal_id"] for p in self.client.get("/me/company-proposals").json()],
                         [made["proposal_id"]])
        self.as_student(OTHER)
        self.assertEqual(self.client.get("/me/company-proposals").json(), [])

    def test_one_proposal_waits_at_a_time(self):
        self.proposal()
        self.assertRefused(self.propose(company_name="อีกบริษัท"), "pending_exists")
        self.assertEqual(self.propose(code=OTHER).status_code, 201)

    def test_after_a_rejection_the_student_may_send_again(self):
        self.reject(self.proposal()["proposal_id"])
        self.assertEqual(self.propose().status_code, 201)

    def test_a_student_with_an_internship_cannot_propose(self):
        company_id, position_id, application_id = uuid4(), uuid4(), uuid4()
        self.add(Company(company_id=company_id, company_name="Acme"))
        self.add(Position(position_id=position_id, company_id=company_id, position_name="Dev"))
        self.add(StudentApplication(application_id=application_id, student_id=1, position_id=position_id,
                                    status="confirmed"))
        self.add(Internship(internship_id=uuid4(), application_id=application_id, student_id=1,
                            position_id=position_id, status="placed"))
        self.assertRefused(self.propose(), "has_internship")

    def test_the_form_is_checked(self):
        for changes in ({"company_name": "   "}, {"province": None}, {"contact_email": "hr"},
                        {"website": "javascript:alert(1)"}, {"end_date": "2027-05-31"},
                        {"job_field_id": str(uuid4())}, {"position_name": "x" * 101}):
            response = self.propose(**changes)
            self.assertEqual(response.status_code, 422, f"{changes} {response.text}")
        self.assertEqual(self.rows(CompanyProposal), [])

    def test_website_is_optional(self):
        self.assertIsNone(self.proposal(website=None)["website"])
        self.assertIsNone(self.proposal(code=OTHER, website="")["website"])

    def test_a_browser_form_with_nothing_chosen_is_accepted(self):
        self.as_student()
        body = "".join(
            f'--x\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'
            for name, value in {**FORM, "job_field_id": "", "website": ""}.items()
        )
        body += ('--x\r\nContent-Disposition: form-data; name="attachment"; filename=""\r\n'
                 "Content-Type: application/octet-stream\r\n\r\n\r\n--x--\r\n")
        response = self.client.post("/me/company-proposals", content=body.encode("utf-8"),
                                    headers={"Content-Type": "multipart/form-data; boundary=x"})
        self.assertEqual(response.status_code, 201, response.text)
        self.assertEqual((response.json()["has_attachment"], response.json()["job_field_id"]), (False, None))

    # -- attachment ------------------------------------------------------

    def test_the_attachment_is_stored_privately_under_a_server_name(self):
        made = self.proposal(file=("../mail.pdf", PDF, "application/pdf"))
        self.assertTrue(made["has_attachment"])
        [(path, content_type)] = self.stored.items()
        self.assertTrue(path.startswith(f"company-proposals/{made['proposal_id']}/"), path)
        self.assertTrue(path.endswith(".pdf"), path)
        self.assertNotIn("mail", path)
        self.assertEqual(content_type, "application/pdf")

        self.as_student()
        own = self.client.get(f"/me/company-proposals/{made['proposal_id']}/attachment")
        self.assertIn(path, own.json()["url"])
        self.as_student(OTHER)
        other = self.client.get(f"/me/company-proposals/{made['proposal_id']}/attachment")
        self.assertEqual(other.status_code, 404)
        self.as_staff()
        staff = self.client.get(f"/staffs/company-proposals/{made['proposal_id']}/attachment")
        self.assertIn(path, staff.json()["url"])

    def test_an_image_is_accepted(self):
        self.assertEqual(self.propose(file=("mail.png", PNG, "image/png")).status_code, 201)

    def test_a_file_that_is_not_what_it_says_is_refused(self):
        for file in (("mail.pdf", b"hello", "application/pdf"), ("mail.exe", PDF, "application/pdf"),
                     ("mail.html", b"<html>", "text/html"), ("mail.pdf", b"", "application/pdf"),
                     ("mail.pdf", PDF + b"x" * (10 * 1024 * 1024), "application/pdf")):
            response = self.propose(file=file)
            self.assertEqual(response.status_code, 422, f"{file[0]} {len(file[1])} {response.text}")
        self.assertEqual(self.stored, {})

    def test_the_file_is_removed_when_the_database_refuses_the_row(self):
        self.proposal()
        # As in a double send: the check passed, the unique index did not.
        with patch.object(company_proposal_service, "_pending", lambda db, student_id: False):
            self.assertRefused(self.propose(file=("mail.pdf", PDF, "application/pdf")), "pending_exists")
        self.assertEqual(len(self.stored), 1)
        self.assertEqual(list(self.stored), self.deleted)

    # -- cancelling ------------------------------------------------------

    def cancel(self, proposal_id, code=ME):
        self.as_student(code)
        return self.client.post(f"/me/company-proposals/{proposal_id}/cancel")

    def test_a_student_cancels_a_waiting_proposal_and_may_send_another(self):
        proposal_id = self.proposal()["proposal_id"]
        response = self.cancel(proposal_id)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["status"], "cancelled")
        [audit] = self.rows(AuditLog)
        self.assertEqual(audit.action_code, "company_proposal.cancel")
        self.assertEqual(self.propose().status_code, 201)

    def test_only_the_sender_cancels(self):
        proposal_id = self.proposal()["proposal_id"]
        self.assertEqual(self.cancel(proposal_id, OTHER).status_code, 404)
        self.as_staff()
        self.assertEqual(self.client.post(f"/me/company-proposals/{proposal_id}/cancel").status_code, 403)
        self.assertEqual(self.rows(CompanyProposal)[0].status, "pending")

    def test_a_decided_or_cancelled_proposal_cannot_change(self):
        approved = self.proposal()["proposal_id"]
        self.approve(approved)
        self.assertRefused(self.cancel(approved), "already_decided")
        cancelled = self.proposal(company_name="อีกบริษัท")["proposal_id"]
        self.cancel(cancelled)
        self.assertRefused(self.cancel(cancelled), "already_decided")
        self.assertRefused(self.approve(cancelled), "already_decided")
        self.assertRefused(self.reject(cancelled), "already_decided")
        self.assertEqual(len(self.rows(Position)), 1)

    # -- staff -----------------------------------------------------------

    def test_staff_see_who_sent_it(self):
        self.proposal()
        self.as_staff()
        [row] = self.client.get("/staffs/company-proposals").json()
        self.assertEqual((row["student_code"], row["student_name"]), (ME, "ภูมิ ทดสอบ"))
        self.assertEqual(row["contact_email"], "hr@new.example.com")

    def test_only_staff_decide(self):
        proposal_id = self.proposal()["proposal_id"]
        self.as_student()
        self.assertEqual(self.client.get("/staffs/company-proposals").status_code, 403)
        for action, body in (("approve", {}), ("reject", {"reason": "x"})):
            response = self.client.post(f"/staffs/company-proposals/{proposal_id}/{action}", json=body)
            self.assertEqual(response.status_code, 403, response.text)

    def test_approval_creates_a_company_and_one_place_for_that_student(self):
        proposal_id = self.proposal()["proposal_id"]
        response = self.approve(proposal_id)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["status"], "approved")

        [company] = self.rows(Company)
        self.assertEqual((company.company_name, company.province, company.website),
                         (FORM["company_name"], "นนทบุรี", "https://new.example.com"))
        # The HR contact stays on the proposal: these two are the company's own.
        self.assertEqual((company.email, company.phone, company.show_on_landing), (None, None, False))
        [position] = self.rows(Position)
        self.assertEqual((position.proposed_by_student_id, position.capacity, position.application_deadline,
                          position.start_date, position.end_date, position.status),
                         (1, 1, None, date(2027, 6, 1), date(2027, 10, 1), "open"))
        self.assertEqual(self.rows(StudentApplication), [])
        [audit] = self.rows(AuditLog)
        self.assertEqual(audit.action_code, "company_proposal.approve")
        self.assertNotIn("hr@", str(audit.details))

        self.as_student(OTHER)
        refused = self.client.post("/applications", json={"position_id": str(position.position_id)})
        self.assertEqual(refused.status_code, 404)
        self.as_student()
        applied = self.client.post("/applications", json={"position_id": str(position.position_id)})
        self.assertEqual(applied.status_code, 201, applied.text)

    def test_other_students_do_not_see_a_company_made_from_a_proposal(self):
        self.approve(self.proposal()["proposal_id"])
        self.assertEqual(self.company_names(ME), [FORM["company_name"]])
        self.assertEqual(self.company_names(OTHER), [])
        [company] = self.rows(Company)
        self.as_student(OTHER)
        self.assertEqual(self.client.get("/companies").json(), [])
        self.assertEqual(self.client.get(f"/companies/{company.company_id}").status_code, 404)

    def test_a_company_with_no_positions_is_still_listed(self):
        self.add(Company(company_id=uuid4(), company_name="Acme"))
        self.assertEqual(self.company_names(OTHER), ["Acme"])

    def test_staff_may_link_a_company_already_listed_without_changing_it(self):
        company_id = uuid4()
        self.add(Company(company_id=company_id, company_name="Acme", address="เดิม"))
        response = self.approve(self.proposal()["proposal_id"], company_id=str(company_id))
        self.assertEqual(response.status_code, 200, response.text)
        [company] = self.rows(Company)
        self.assertEqual((company.company_name, company.address, company.province), ("Acme", "เดิม", None))
        self.assertEqual(self.rows(Position)[0].company_id, company_id)

    def test_a_company_the_student_could_not_see_cannot_be_linked(self):
        proposal_id = self.proposal()["proposal_id"]
        for fields in ({"status": "paused", "status_reason": "x"}, {"status": "blocked", "status_reason": "x"},
                       {"is_active": False}):
            company_id = uuid4()
            self.add(Company(company_id=company_id, company_name="Acme", **fields))
            self.assertRefused(self.approve(proposal_id, company_id=str(company_id)), "company_unavailable")
        self.assertRefused(self.approve(proposal_id, company_id=str(uuid4())), "company_unavailable")
        self.assertEqual(self.rows(Position), [])

    def test_staff_may_set_the_job_field(self):
        chosen, off = uuid4(), uuid4()
        self.add(JobField(job_field_id=chosen, name="Data"), JobField(job_field_id=off, name="Old", is_active=False))
        proposal_id = self.proposal()["proposal_id"]
        self.assertEqual(self.approve(proposal_id, job_field_id=str(off)).status_code, 422)
        self.assertEqual(self.approve(proposal_id, job_field_id=str(chosen)).status_code, 200)
        self.assertEqual(self.rows(Position)[0].job_field_id, chosen)

    def test_a_decided_proposal_stays_decided(self):
        proposal_id = self.proposal()["proposal_id"]
        self.assertEqual(self.approve(proposal_id).status_code, 200)
        self.assertRefused(self.approve(proposal_id), "already_decided")
        self.assertRefused(self.reject(proposal_id), "already_decided")
        self.assertEqual((len(self.rows(Company)), len(self.rows(Position))), (1, 1))

    def test_rejecting_needs_a_reason(self):
        proposal_id = self.proposal()["proposal_id"]
        self.assertEqual(self.reject(proposal_id, reason="   ").status_code, 422)
        response = self.reject(proposal_id, reason="  บริษัทไม่รับนักศึกษา  ")
        self.assertEqual(response.status_code, 200, response.text)
        self.as_student()
        [mine] = self.client.get("/me/company-proposals").json()
        self.assertEqual((mine["status"], mine["review_note"]), ("rejected", "บริษัทไม่รับนักศึกษา"))
        self.assertEqual(self.rows(AuditLog)[0].action_code, "company_proposal.reject")


if __name__ == "__main__":
    unittest.main()
