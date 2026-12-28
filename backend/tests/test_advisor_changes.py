"""Changing an advisor, the quota warning and assigning several at once (R8, R12, R36)."""

import unittest
from datetime import date, datetime, timezone
from uuid import uuid4

from fastapi import HTTPException

from tests.test_placement_confirm import END, START, STAFF, YEAR, PlacementTestCase

from app.models.advisor import Advisor
from app.models.advisor_assignment import AdvisorStudentAssignment
from app.models.coop_visit import CoopVisit
from app.models.internship import Internship
from app.models.user import User
from app.models.weekly_diary import WeeklyDiary
from app.models.weekly_period import WeeklyPeriod
from app.schemas.advisor_assignment import AdvisorQuota
from app.services import advisor_assignment_service as advisors
from app.services import application_service, coop_visit_service, phone_service, weekly_diary_service


class AdvisorTestCase(PlacementTestCase):
    def setUp(self):
        super().setUp()
        self.old, self.new = self._advisor("old"), self._advisor("new")
        for number in (1, 2, 3):
            self._placed(number)
        self.db.commit()

    def _advisor(self, name, active=True):
        user = User(user_id=uuid4(), email=f"{name}@kmutnb.ac.th", role="advisor", is_active=active)
        advisor = Advisor(advisor_id=uuid4(), user_id=user.user_id, first_name=name, last_name="Ajarn")
        self.db.add_all([user, advisor])
        return advisor

    def _placed(self, number):
        application = self._apply(number, status="confirmed")
        internship = Internship(
            internship_id=uuid4(), student_id=number, position_id=self.position.position_id,
            application_id=application.application_id, status="placed", start_date=START, end_date=END)
        self.db.add(internship)
        return internship

    def as_advisor(self, advisor):
        return {"sub": str(advisor.advisor_id), "role": "advisor"}

    def assign(self, students, advisor=None, confirmed=False):
        return advisors.assign_advisor(
            self.db, self.staff, students, (advisor or self.old).advisor_id, confirmed)

    def change(self, assignment_id, advisor=None, reason="ลาศึกษาต่อ", confirmed=False):
        return advisors.change_advisor(
            self.db, self.staff, assignment_id, (advisor or self.new).advisor_id, reason, confirmed)

    def refused_with(self, status_code, call):
        with self.assertRaises(HTTPException) as raised:
            call()
        self.assertEqual(raised.exception.status_code, status_code, raised.exception.detail)
        self.db.rollback()
        return raised.exception.detail

    def rows(self):
        return self.db.query(AdvisorStudentAssignment).order_by(AdvisorStudentAssignment.student_id).all()

    def set_quota(self, value):
        advisors.set_advisor_quota(self.db, self.staff, AdvisorQuota(advisor_student_quota=value))


class ChangeTests(AdvisorTestCase):
    def test_keeps_the_old_row_as_ended_and_adds_the_new_one(self):
        first = self.assign([1])[0]
        second = self.change(first.assignment_id)

        self.assertEqual(second.advisor_id, self.new.advisor_id)
        old, new = sorted(self.rows(), key=lambda row: row.status != "ended")
        self.assertEqual((old.status, old.advisor_id, old.end_reason, old.ended_by_staff_id),
                         ("ended", self.old.advisor_id, "ลาศึกษาต่อ", STAFF))
        self.assertIsNotNone(old.ended_at)
        self.assertEqual((new.status, new.advisor_id), ("active", self.new.advisor_id))

    def test_an_ended_row_cannot_be_changed_again(self):
        first = self.assign([1])[0]
        self.change(first.assignment_id)
        self.refused_with(409, lambda: self.change(first.assignment_id, self.old))

    def test_refused_for_the_same_advisor_or_an_unknown_assignment(self):
        first = self.assign([1])[0]
        self.refused_with(409, lambda: self.change(first.assignment_id, self.old))
        self.refused_with(404, lambda: self.change(uuid4()))
        self.assertEqual([row.status for row in self.rows()], ["active"])

    def test_refused_for_a_disabled_advisor(self):
        gone = self._advisor("gone", active=False)
        self.db.commit()
        first = self.assign([1])[0]
        self.refused_with(409, lambda: self.change(first.assignment_id, gone))

    def test_works_after_the_placement_was_cancelled_and_the_list_still_shows_it(self):
        first = self.assign([1])[0]
        internship = self.db.query(Internship).filter(Internship.student_id == 1).one()
        internship.status, internship.cancel_reason = "cancelled", "x"
        internship.closed_at, internship.closed_by_staff_id = datetime.now(timezone.utc), STAFF
        self.db.commit()

        listed = advisors.list_assignments(self.db, self.staff)
        self.assertEqual([(row.student_id, row.internship_status, row.company_name) for row in listed],
                         [(1, None, "")])
        self.assertEqual(self.change(first.assignment_id).advisor_id, self.new.advisor_id)


class OldAdvisorAccessTests(AdvisorTestCase):
    """Every reader of the assignment table must ignore ended rows."""

    def setUp(self):
        super().setUp()
        student_user = User(user_id=uuid4(), email="s1@email.kmutnb.ac.th", role="student", phone="0812345678")
        self.db.add(student_user)
        self.students[1].user_id = student_user.user_id
        self.students[1].is_active = True
        self.student_user = student_user
        internship = self.db.query(Internship).filter(Internship.student_id == 1).one()
        self.db.add(CoopVisit(
            visit_id=uuid4(), internship_id=internship.internship_id, student_id=1, visitor_role="staff",
            visitor_id=STAFF, visit_date=date.today(), status="scheduled", created_by_staff_id=STAFF))
        period = WeeklyPeriod(period_id=uuid4(), internship_id=internship.internship_id, week_no=1, start_date=START,
                              end_date=START, student_deadline_at=datetime.now(timezone.utc))
        self.db.add(period)
        self.db.add(WeeklyDiary(
            diary_id=uuid4(), student_id=1, internship_id=internship.internship_id, period_id=period.period_id,
            work_content="w", status="submitted", submitted_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc)))
        self.db.commit()
        self.first = self.assign([1])[0]

    def seen_by(self, advisor):
        user = self.as_advisor(advisor)
        account = self.db.get(User, advisor.user_id)
        return {
            "students": len(advisors.list_my_advisor_students(self.db, user)),
            "applications": len(application_service.list_advisor_applications(self.db, user)),
            "visits": len(coop_visit_service.list_advisor_visits(self.db, user)),
            "diaries": len(weekly_diary_service.list_for_advisor(self.db, user, None)),
            "diary access": weekly_diary_service._assigned(self.db, advisor.advisor_id).count(),
            "phone": int(phone_service.can_view_phone(self.db, account, "advisor", self.student_user)),
        }

    def test_the_old_advisor_sees_nothing_after_the_change(self):
        everything = dict.fromkeys(
            ("students", "applications", "visits", "diaries", "diary access", "phone"), 1)
        nothing = dict.fromkeys(everything, 0)
        self.assertEqual(self.seen_by(self.old), everything)

        self.change(self.first.assignment_id)

        self.assertEqual(self.seen_by(self.old), nothing)
        self.assertEqual(self.seen_by(self.new), everything)
        self.assertEqual(advisors.get_my_advisor(self.db, self.as_student(1)).advisor_id, self.new.advisor_id)


class AssignTests(AdvisorTestCase):
    def test_assigns_several_at_once(self):
        result = self.assign([2, 1, 2])
        self.assertEqual([row.student_id for row in result], [1, 2])
        self.assertEqual([row.over_quota for row in result], [False, False])
        self.assertEqual(len(self.rows()), 2)

    def test_one_student_who_has_an_advisor_stops_the_whole_batch(self):
        self.assign([2])
        self.refused_with(409, lambda: self.assign([1, 2, 3], self.new))
        self.assertEqual([row.student_id for row in self.rows()], [2])

    def test_eligible_and_list_drop_ended_rows(self):
        first = self.assign([1])[0]
        self.change(first.assignment_id)
        self.assertEqual([row.student_id for row in advisors.list_eligible_students(self.db, self.staff)], [2, 3])
        self.assertEqual([row.advisor_id for row in advisors.list_assignments(self.db, self.staff)],
                         [self.new.advisor_id])


class QuotaTests(AdvisorTestCase):
    def test_no_quota_means_no_warning(self):
        self.assertEqual(len(self.assign([1, 2, 3])), 3)

    def test_over_the_quota_needs_a_second_yes_and_counts_the_whole_batch(self):
        self.set_quota(2)
        self.assign([1])
        detail = self.refused_with(409, lambda: self.assign([2, 3]))
        self.assertEqual({k: detail[k] for k in ("code", "student_count", "quota", "adding")},
                         {"code": "over_quota", "student_count": 1, "quota": 2, "adding": 2})
        self.assertEqual(len(self.rows()), 1)

        self.assertEqual([row.over_quota for row in self.assign([2, 3], confirmed=True)], [True, True])

    def test_filling_the_quota_is_not_over_it(self):
        self.set_quota(2)
        self.assertEqual([row.over_quota for row in self.assign([1, 2])], [False, False])

    def test_changing_to_a_full_advisor_warns_too(self):
        self.set_quota(1)
        self.assign([1], self.new)
        second = self.assign([2])[0]
        self.assertEqual(self.refused_with(409, lambda: self.change(second.assignment_id))["code"], "over_quota")
        self.assertTrue(self.change(second.assignment_id, confirmed=True).over_quota)

    def test_the_advisor_list_shows_load_and_quota(self):
        self.set_quota(12)
        self.assign([1, 2])
        listed = {row.advisor_name: (row.student_count, row.quota)
                  for row in advisors.list_active_advisors(self.db, self.staff)}
        self.assertEqual(listed, {"new Ajarn": (0, 12), "old Ajarn": (2, 12)})

    def test_the_setting_can_be_read_and_emptied(self):
        self.set_quota(12)
        self.assertEqual(advisors.get_advisor_quota(self.db).advisor_student_quota, 12)
        self.set_quota(None)
        self.assertIsNone(advisors.get_advisor_quota(self.db).advisor_student_quota)


if __name__ == "__main__":
    unittest.main()
