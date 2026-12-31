"""A student confirms an offer; staff fix its dates or cancel it (R7, R32, R35).

Offline: in-memory SQLite, the service functions called directly.
"""

import unittest
from datetime import date, datetime, timedelta, timezone
from unittest import mock
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import create_engine, event
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool


@compiles(JSONB, "sqlite")
def _compile_jsonb_for_sqlite(type_, compiler, **kw):
    return "JSON"


from app import models  # noqa: E402,F401
from app.config import settings  # noqa: E402
from app.core.round_phase import BANGKOK  # noqa: E402
from app.database import Base  # noqa: E402
from app.models.academic_year import AcademicYear  # noqa: E402
from app.models.advisor import Advisor  # noqa: E402
from app.models.advisor_assignment import AdvisorStudentAssignment  # noqa: E402
from app.models.application import StudentApplication  # noqa: E402
from app.models.company import Company  # noqa: E402
from app.models.company_proposal import CompanyProposal  # noqa: E402
from app.models.coop_visit import CoopVisit  # noqa: E402
from app.models.cwie_setting import CwieSetting  # noqa: E402
from app.models.document_type import DocumentType  # noqa: E402
from app.models.examination import Examination  # noqa: E402
from app.models.internship import Internship  # noqa: E402
from app.models.mentor import Mentor  # noqa: E402
from app.models.mentor_assignment import MentorAssignment  # noqa: E402
from app.models.position import Position  # noqa: E402
from app.models.staff import Staff  # noqa: E402
from app.models.student import Student  # noqa: E402
from app.models.student_document import StudentDocument  # noqa: E402
from app.models.user import User  # noqa: E402
from app.models.weekly_diary import WeeklyDiary
from app.models.weekly_period import WeeklyPeriod  # noqa: E402
from app.services import application_service as service  # noqa: E402
from app.services import advisor_assignment_service, examination_service, mentor_service  # noqa: E402
from app.services.position_capacity import places_taken  # noqa: E402

YEAR = uuid4()
STAFF = uuid4()
TODAY = datetime.now(BANGKOK).date()
START, END = TODAY + timedelta(days=30), TODAY + timedelta(days=150)


def _thai(day):
    months = "ม.ค. ก.พ. มี.ค. เม.ย. พ.ค. มิ.ย. ก.ค. ส.ค. ก.ย. ต.ค. พ.ย. ธ.ค.".split()
    return f"{day.day} {months[day.month - 1]}"


class PlacementTestCase(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)

        @event.listens_for(engine, "connect")
        def _register(connection, _record):
            connection.create_function("gen_random_uuid", 0, lambda: uuid4().hex)

        Base.metadata.create_all(engine)
        self.addCleanup(engine.dispose)
        self.db = sessionmaker(bind=engine, autoflush=False)()
        self.addCleanup(self.db.close)
        patcher = mock.patch.object(settings, "PLACEMENT_CONFIRM_ENABLED", True)
        patcher.start()
        self.addCleanup(patcher.stop)

        self.db.add(AcademicYear(year_id=YEAR, year_be=2569, year_ce=2026, semester=1, is_current=True))
        staff_user = User(user_id=uuid4(), email="staff@kmutnb.ac.th", role="staff")
        self.db.add_all([staff_user, Staff(staff_id=STAFF, user_id=staff_user.user_id,
                                           first_name="S", last_name="T")])
        self.staff = {"sub": str(STAFF), "role": "staff"}
        self.company = self._company()
        self.position = self._position(self.company)
        self.students = {n: self._student(n) for n in (1, 2, 3)}
        # One required document, approved for everyone: confirming needs it (R38).
        self.required = self._document_type("หนังสือส่งตัว")
        self.documents = {n: self._document(n, self.required) for n in (1, 2, 3)}
        self.db.commit()

    # -- seed helpers -----------------------------------------------------
    def _company(self, **values):
        company = Company(company_id=uuid4(), company_name="บริษัท ทดสอบ", **values)
        self.db.add(company)
        return company

    def _position(self, company, capacity=2, **values):
        position = Position(position_id=uuid4(), company_id=company.company_id, position_name="Intern",
                            capacity=capacity, status="open", start_date=START, end_date=END, **values)
        self.db.add(position)
        return position

    def _student(self, number):
        student = Student(id=number, student_id=f"670406261123{number}", first_name="A", last_name=str(number),
                          email=f"s{number}@email.kmutnb.ac.th", academic_year_id=YEAR)
        self.db.add(student)
        return student

    def _document_type(self, name, **values):
        values.setdefault("is_required", True)
        row = DocumentType(document_type_id=uuid4(), name=name, **values)
        self.db.add(row)
        return row

    def _document(self, student, document_type, status="approved"):
        row = StudentDocument(
            document_id=uuid4(), student_id=student, document_type_id=document_type.document_type_id,
            academic_year_id=YEAR, file_path=f"student-documents/{student}/x.pdf", status=status,
            review_comment="x" if status == "rejected" else None,
            reviewed_at=None if status == "submitted" else datetime.now(timezone.utc))
        self.db.add(row)
        return row

    def _apply(self, student=1, position=None, status="placement_offered", **values):
        if status == "placement_offered":
            values.setdefault("start_date", START)
            values.setdefault("end_date", END)
        application = StudentApplication(
            application_id=uuid4(), student_id=student, status=status,
            position_id=(position or self.position).position_id, **values)
        self.db.add(application)
        self.db.commit()
        return application

    def as_student(self, number=1):
        return {"sub": self.students[number].student_id, "role": "student"}

    def confirm(self, application, student=1):
        return service.confirm_placement(self.db, self.as_student(student), application.application_id)

    def refused(self, code, call):
        with self.assertRaises(HTTPException) as raised:
            call()
        self.assertEqual(raised.exception.detail["code"], code)
        self.db.rollback()

    def status_of(self, application):
        self.db.expire_all()
        return self.db.get(StudentApplication, application.application_id).status


class AfterCancellationReaderTests(PlacementTestCase):
    """A student may now have a cancelled placement beside the real one (M4)."""

    def setUp(self):
        super().setUp()
        advisor_user = User(user_id=uuid4(), email="advisor@kmutnb.ac.th", role="advisor")
        mentor_user = User(user_id=uuid4(), email="mentor@example.com", role="mentor")
        advisor = Advisor(advisor_id=uuid4(), user_id=advisor_user.user_id, first_name="A", last_name="D")
        mentor = Mentor(mentor_id=uuid4(), user_id=mentor_user.user_id, first_name="M", last_name="T",
                        company_id=self.company.company_id, academic_year_id=YEAR)
        self.db.add_all([advisor_user, mentor_user, advisor, mentor])
        self.advisor = {"sub": str(advisor.advisor_id), "role": "advisor"}
        self.mentor = {"sub": str(mentor.mentor_id), "role": "mentor"}
        # Student 1 was cancelled and placed again; student 2 was only cancelled.
        self.old = self._placement(1, "cancelled")
        self.placed = self._placement(1, "placed")
        self._placement(2, "cancelled")
        self.db.add(MentorAssignment(
            assignment_id=uuid4(), internship_id=self.placed.internship_id, mentor_id=mentor.mentor_id))
        for student in (1, 2):
            self.db.add(AdvisorStudentAssignment(
                assignment_id=uuid4(), student_id=student, advisor_id=advisor.advisor_id))
        self.db.commit()

    def _placement(self, student, status):
        cancelled = status == "cancelled"
        application = self._apply(student, status="withdrawn" if cancelled else "confirmed")
        closing = {"closed_at": datetime.now(timezone.utc), "closed_by_staff_id": STAFF,
                   "cancel_reason": "x"} if cancelled else {}
        internship = Internship(
            internship_id=uuid4(), student_id=student, position_id=self.position.position_id,
            application_id=application.application_id, status=status, start_date=START, end_date=END,
            **closing)
        self.db.add(internship)
        self.db.add(Examination(
            examination_id=uuid4(), internship_id=internship.internship_id, student_id=student,
            exam_date=datetime.now(timezone.utc), created_by_staff_id=STAFF))
        self.db.commit()
        return internship

    def test_lists_show_the_placed_row_once_and_nothing_for_the_cancelled_student(self):
        lists = {
            "eligible": advisor_assignment_service.list_eligible_students(self.db, self.staff, True),
            "assignments": advisor_assignment_service.list_assignments(self.db, self.staff),
            "advisor": advisor_assignment_service.list_my_advisor_students(self.db, self.advisor),
            "advisor queue": service.list_advisor_applications(self.db, self.advisor),
            "mentor": mentor_service.list_mentor_students(self.db, self.mentor),
        }
        # The advisor stays with a student whose placement was cancelled, so Staff see that row too.
        self.assertEqual(sorted((row.student_id, row.internship_status or "") for row in lists.pop("assignments")),
                         [(1, "placed"), (2, "")])
        for name, rows in lists.items():
            with self.subTest(name):
                self.assertEqual(len(rows), 1, rows)
        self.assertEqual(lists["eligible"][0].internship_id, self.placed.internship_id)
        self.assertEqual(lists["mentor"][0].internship_id, self.placed.internship_id)
        self.assertEqual(places_taken(self.db, [self.position.position_id])[self.position.position_id], 1)

    def test_a_student_sees_no_exam_of_a_cancelled_placement(self):
        mine = examination_service.list_student_examinations(self.db, self.as_student(1))
        self.assertEqual([row.internship_id for row in mine], [self.placed.internship_id])
        self.assertEqual(examination_service.list_student_examinations(self.db, self.as_student(2)), [])


class ConfirmTests(PlacementTestCase):
    def test_creates_the_internship_and_its_weeks(self):
        application = self._apply()
        response, notices = self.confirm(application)

        self.assertEqual(response.status, "confirmed")
        self.assertEqual(notices, [])
        internship = self.db.query(Internship).one()
        self.assertEqual(
            (internship.application_id, internship.status, internship.start_date, internship.end_date),
            (application.application_id, "placed", START, END),
        )
        weeks = self.db.query(WeeklyPeriod).order_by(WeeklyPeriod.week_no).all()
        self.assertEqual([w.week_no for w in weeks], list(range(1, len(weeks) + 1)))
        self.assertEqual((weeks[0].start_date, weeks[-1].end_date), (START, END))
        self.assertTrue(all(w.internship_id == internship.internship_id for w in weeks))

    def test_saves_in_an_order_the_foreign_keys_accept(self):
        application = self._apply()
        # Postgres checks them; SQLite only when asked.
        self.db.connection().exec_driver_sql("PRAGMA foreign_keys=ON")
        self.assertEqual(self.confirm(application)[0].status, "confirmed")

    def test_with_no_setting_a_week_is_due_on_its_sunday(self):
        self.confirm(self._apply())
        first = self.db.query(WeeklyPeriod).order_by(WeeklyPeriod.week_no).first()
        sunday = first.start_date + timedelta(days=6 - first.start_date.weekday())
        deadline = first.student_deadline_at.replace(tzinfo=first.student_deadline_at.tzinfo or timezone.utc)
        self.assertEqual(deadline.astimezone(BANGKOK).replace(tzinfo=None),
                         datetime.combine(sunday, datetime.min.time()).replace(hour=23, minute=59))

    def test_the_deadline_uses_this_years_setting(self):
        self.db.add(CwieSetting(cwie_setting_id=uuid4(), academic_year_id=YEAR, diary_deadline_days=2))
        self.confirm(self._apply())
        first = self.db.query(WeeklyPeriod).order_by(WeeklyPeriod.week_no).first()
        sunday = first.start_date + timedelta(days=6 - first.start_date.weekday())
        deadline = first.student_deadline_at
        # SQLite drops the zone; the value is stored as UTC.
        self.assertEqual(deadline.replace(tzinfo=deadline.tzinfo or timezone.utc).astimezone(BANGKOK),
                         datetime.combine(sunday + timedelta(days=2), datetime.min.time(), BANGKOK)
                         .replace(hour=23, minute=59))

    def test_is_closed_while_the_flag_is_off(self):
        application = self._apply()
        with mock.patch.object(settings, "PLACEMENT_CONFIRM_ENABLED", False):
            self.refused("confirm_closed", lambda: self.confirm(application))
        self.assertEqual(self.status_of(application), "placement_offered")

    def test_needs_an_offer(self):
        application = self._apply(status="interview_passed")
        self.refused("wrong_status", lambda: self.confirm(application))

    def test_another_students_application_reads_as_missing(self):
        application = self._apply(student=2)
        with self.assertRaises(HTTPException) as raised:
            self.confirm(application, student=1)
        self.assertEqual(raised.exception.status_code, 404)

    def test_withdraws_the_other_open_applications(self):
        others = [self._apply(position=self._position(self.company), status=s, start_date=None)
                  for s in ("pending_review", "interview_passed", "placement_offered")]
        closed = self._apply(position=self._position(self.company), status="interview_rejected")
        self.confirm(self._apply())
        self.assertEqual([self.status_of(a) for a in others], ["withdrawn"] * 3)
        self.assertEqual(self.status_of(closed), "interview_rejected")

    def test_the_last_place_closes_the_undecided_applications(self):
        self.position.capacity = 1
        waiting = self._apply(student=2, status="pending_review")
        passed = self._apply(student=3, status="interview_passed")
        _, notices = self.confirm(self._apply())
        self.db.expire_all()
        self.assertEqual(
            [(a.status, a.closed_reason) for a in (self.db.get(StudentApplication, x.application_id)
                                                  for x in (waiting, passed))],
            [("interview_rejected", "position_full"), ("placement_rejected", "position_full")],
        )
        self.assertEqual(sorted(n[0] for n in notices), ["s2@email.kmutnb.ac.th", "s3@email.kmutnb.ac.th"])
        self.assertTrue(all("ตำแหน่งรับครบแล้ว" in n[2] for n in notices))

    def test_a_free_place_leaves_the_others_waiting(self):
        waiting = self._apply(student=2, status="pending_review")
        self.confirm(self._apply())
        self.assertEqual(self.status_of(waiting), "pending_review")

    def test_refused_when_the_places_are_already_taken(self):
        first = self._apply(student=2)
        self.confirm(first, student=2)
        application = self._apply()
        self.position.capacity = 1
        self.db.commit()
        self.refused("position_full", lambda: self.confirm(application))

    def test_refused_after_the_start_date_but_not_on_it(self):
        late = self._apply(start_date=TODAY - timedelta(days=1), end_date=END)
        self.refused("start_passed", lambda: self.confirm(late))
        late = self.db.get(StudentApplication, late.application_id)
        late.start_date = TODAY
        self.db.commit()
        self.assertEqual(self.confirm(late)[0].status, "confirmed")

    def test_refused_without_dates(self):
        application = self._apply(start_date=None, end_date=None)
        self.refused("dates_missing", lambda: self.confirm(application))

    def test_refused_when_the_company_is_blocked_or_removed(self):
        application = self._apply()
        for field, value in (("status", "blocked"), ("is_active", False)):
            with self.subTest(field=field):
                company = self.db.get(Company, self.company.company_id)
                company.status, company.is_active = "active", True
                setattr(company, field, value)
                self.db.commit()
                self.refused("company_unavailable", lambda: self.confirm(application))

    def test_a_paused_company_can_still_be_confirmed(self):
        application = self._apply()
        self.db.get(Company, self.company.company_id).status = "paused"
        self.db.commit()
        self.assertEqual(self.confirm(application)[0].status, "confirmed")

    def test_cancels_a_proposal_still_waiting(self):
        proposal = CompanyProposal(
            proposal_id=uuid4(), student_id=1, academic_year_id=YEAR, company_name="a", address="a",
            province="a", position_name="a", job_description="a", contact_name="a", contact_email="a@b.co",
            contact_phone="1", start_date=START, end_date=END, status="pending")
        self.db.add(proposal)
        self.confirm(self._apply())
        self.db.expire_all()
        self.assertEqual(self.db.get(CompanyProposal, proposal.proposal_id).status, "cancelled")


class CancelTests(PlacementTestCase):
    def setUp(self):
        super().setUp()
        self.position.capacity = 1
        self.application = self._apply()
        self.confirm(self.application)

    def cancel(self, reason="บริษัทปิดโครงการ"):
        return service.cancel_placement(self.db, self.staff, self.application.application_id, reason)

    def test_frees_the_place_and_tells_the_student(self):
        response, notice = self.cancel()
        self.assertEqual(response.status, "withdrawn")
        internship = self.db.query(Internship).one()
        self.assertEqual((internship.status, internship.cancel_reason, internship.closed_by_staff_id),
                         ("cancelled", "บริษัทปิดโครงการ", STAFF))
        self.assertIsNotNone(internship.closed_at)
        self.assertEqual(places_taken(self.db, [self.position.position_id]), {})
        self.assertEqual(notice[0], "s1@email.kmutnb.ac.th")
        # The reason is for staff only.
        self.assertNotIn("บริษัทปิดโครงการ", " ".join(notice[2]))

    def test_the_student_may_apply_and_be_placed_again(self):
        self.cancel()
        again = self._apply()
        self.assertEqual(self.confirm(again)[0].status, "confirmed")
        matching = service.get_my_matching(self.db, self.as_student())
        self.assertEqual(matching.internship.application_id, again.application_id)

    def test_a_cancelled_placement_is_not_shown_as_current(self):
        self.cancel()
        self.assertIsNone(service.get_my_matching(self.db, self.as_student()).internship)

    def test_open_visits_go_with_the_placement(self):
        internship = self.db.query(Internship).one()
        self.db.add(CoopVisit(visit_id=uuid4(), internship_id=internship.internship_id, round_no=1,
                              visit_at=datetime.now(timezone.utc), location="ออนไลน์"))
        self.db.commit()
        self.cancel()
        visit = self.db.query(CoopVisit).one()
        self.assertEqual((visit.status, visit.cancel_reason), ("cancelled", "ยกเลิกที่ฝึก"))

    def test_not_after_it_started(self):
        internship = self.db.query(Internship).one()
        internship.start_date = TODAY
        self.db.commit()
        self.refused("already_started", self.cancel)

    def test_not_twice(self):
        self.cancel()
        self.refused("wrong_status", self.cancel)


class DateTests(PlacementTestCase):
    def change(self, application, start, end):
        return service.set_placement_dates(self.db, self.staff, application.application_id, start, end)

    def test_changes_this_application_only(self):
        application = self._apply()
        response, old = self.change(application, START + timedelta(days=7), END)
        self.assertEqual(response.start_date, START + timedelta(days=7))
        self.assertEqual(old, {"start_date": START.isoformat(), "end_date": END.isoformat()})
        self.assertEqual(self.db.get(Position, self.position.position_id).start_date, START)

    def test_only_an_open_offer_or_a_running_placement(self):
        application = self._apply(status="interview_passed")
        self.refused("wrong_status", lambda: self.change(application, START, END))


class ConfirmedDateTests(PlacementTestCase):
    """Dates changed after confirmation (R13, R39): weeks with work are never shortened or removed."""

    def setUp(self):
        super().setUp()
        self.application = self._apply()
        self.confirm(self.application)

    def change(self, start, end):
        return service.set_placement_dates(self.db, self.staff, self.application.application_id, start, end)

    def weeks(self):
        self.db.expire_all()
        return self.db.query(WeeklyPeriod).order_by(WeeklyPeriod.week_no).all()

    def write_diary(self, week):
        self.db.add(WeeklyDiary(diary_id=uuid4(), student_id=1, internship_id=week.internship_id,
                                period_id=week.period_id))
        self.db.commit()

    def test_a_placement_with_no_weeks_yet_gets_them(self):
        """Rows confirmed before weeks existed have none (one such row on the real database)."""
        self.db.query(WeeklyPeriod).delete()
        self.db.commit()
        self.change(START, END)
        after = self.weeks()
        self.assertEqual((after[0].start_date, after[-1].end_date), (START, END))
        self.assertEqual([week.week_no for week in after], list(range(1, len(after) + 1)))

    def test_a_later_end_adds_weeks_and_keeps_the_others(self):
        before = [week.period_id for week in self.weeks()]
        self.change(START, END + timedelta(days=14))
        after = self.weeks()
        self.assertEqual([week.period_id for week in after][:len(before)], before)
        self.assertEqual([week.week_no for week in after], list(range(1, len(after) + 1)))
        self.assertEqual(after[-1].end_date, END + timedelta(days=14))
        internship = self.db.query(Internship).one()
        self.assertEqual((internship.start_date, internship.end_date), (START, END + timedelta(days=14)))

    def test_a_later_start_says_which_side(self):
        first = self.weeks()[0]
        self.write_diary(first)
        with self.assertRaises(HTTPException) as raised:
            self.change(START + timedelta(days=1), END)
        self.assertIn(f"เลื่อนวันเริ่มหลัง {_thai(first.start_date)} ไม่ได้", raised.exception.detail["message"])

    def test_an_earlier_end_removes_empty_weeks(self):
        self.change(START, START + timedelta(days=6))
        self.assertEqual(self.weeks()[-1].end_date, START + timedelta(days=6))
        self.assertLessEqual(len(self.weeks()), 2)

    def test_a_week_with_work_cannot_be_removed_or_shortened(self):
        last = self.weeks()[-1]
        self.write_diary(last)
        count = len(self.weeks())
        for end in (last.end_date - timedelta(days=1), last.start_date - timedelta(days=1)):
            with self.assertRaises(HTTPException) as raised:
                self.change(START, end)
            self.assertEqual(raised.exception.detail["code"], "week_has_work")
            self.assertIn(f"เลื่อนวันสิ้นสุดก่อน {_thai(last.end_date)} ไม่ได้", raised.exception.detail["message"])
            self.db.rollback()
        self.assertEqual(len(self.weeks()), count)
        self.assertEqual(self.db.query(Internship).one().end_date, END)

    def test_an_earlier_start_renumbers_and_keeps_the_work_on_its_week(self):
        first = self.weeks()[0]
        self.write_diary(first)
        key = first.period_id
        self.change(START - timedelta(days=14), END)
        moved = self.db.get(WeeklyPeriod, key)
        self.assertEqual(moved.week_no, 3)
        self.assertLessEqual(moved.start_date, START)
        self.assertEqual([week.week_no for week in self.weeks()], list(range(1, len(self.weeks()) + 1)))

    def test_not_after_it_closed(self):
        internship = self.db.query(Internship).one()
        internship.status, internship.closed_at = "closed", datetime.now(timezone.utc)
        internship.closed_by_staff_id = STAFF
        self.db.commit()
        self.refused("wrong_status", lambda: self.change(START, END))


class DocumentBlockTests(PlacementTestCase):
    """R38: no confirming until every required document is approved."""

    def matching(self):
        return service.get_my_matching(self.db, self.as_student())

    def refusal(self, application):
        with self.assertRaises(HTTPException) as raised:
            self.confirm(application)
        self.db.rollback()
        return raised.exception.detail

    def test_each_unapproved_state_blocks_and_names_the_document(self):
        application = self._apply()
        document = self.documents[1]
        for status in ("submitted", "rejected", None):
            with self.subTest(status):
                if status is None:
                    self.db.delete(document)
                else:
                    document.status = status
                    document.review_comment = "x" if status == "rejected" else None
                    document.reviewed_at = None if status == "submitted" else datetime.now(timezone.utc)
                self.db.commit()
                detail = self.refusal(application)
                self.assertEqual((detail["code"], detail["missing"]), ("documents_missing", ["หนังสือส่งตัว"]))
                self.assertEqual(self.matching().missing_documents, ["หนังสือส่งตัว"])
        self.assertEqual(self.status_of(application), "placement_offered")
        self.assertEqual(self.db.query(Internship).count(), 0)

    def test_with_no_required_type_set_up_nobody_confirms(self):
        application = self._apply()
        self.required.is_required = False
        self.db.commit()
        self.assertEqual(self.refusal(application)["code"], "documents_not_set")
        self.assertFalse(self.matching().documents_set_up)

    def test_optional_template_and_switched_off_types_do_not_block(self):
        self._document_type("เสริม", is_required=False)
        self._document_type("Timesheet", kind="template", is_required=False)
        self._document_type("เลิกใช้", is_active=False)
        self.db.commit()
        self.assertEqual((self.matching().documents_set_up, self.matching().missing_documents), (True, []))
        self.assertEqual(self.confirm(self._apply())[0].status, "confirmed")

    def test_a_new_required_type_leaves_a_confirmed_placement_alone(self):
        self.confirm(self._apply())
        self._document_type("ใหม่")
        self.db.commit()
        self.assertEqual(self.db.query(Internship).one().status, "placed")


class MatchingFlagTests(PlacementTestCase):
    def test_tells_the_page_whether_confirming_is_open(self):
        self.assertTrue(service.get_my_matching(self.db, self.as_student()).confirm_enabled)
        with mock.patch.object(settings, "PLACEMENT_CONFIRM_ENABLED", False):
            self.assertFalse(service.get_my_matching(self.db, self.as_student()).confirm_enabled)


if __name__ == "__main__":
    unittest.main()
