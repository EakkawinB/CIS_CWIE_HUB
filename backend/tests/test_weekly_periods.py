"""Weeks of a placement (R10): Monday to Sunday, cut to the real dates."""

import unittest
from datetime import date, datetime, timedelta, timezone

from app.services.weekly_periods import plan_weeks

BANGKOK = timezone(timedelta(hours=7))


def due(year, month, day):
    return datetime(year, month, day, 23, 59, tzinfo=BANGKOK)


class PlanWeeksTests(unittest.TestCase):
    def test_with_no_days_added_each_week_is_due_on_its_own_sunday(self):
        weeks = plan_weeks(date(2027, 1, 6), date(2027, 1, 12), 0)
        self.assertEqual([week[3] for week in weeks], [due(2027, 1, 10), due(2027, 1, 17)])

    def test_first_and_last_weeks_are_cut_and_due_the_following_monday(self):
        # Wednesday 6 Jan 2027 to Tuesday 19 Jan 2027.
        self.assertEqual(
            plan_weeks(date(2027, 1, 6), date(2027, 1, 19), 1),
            [
                (1, date(2027, 1, 6), date(2027, 1, 10), due(2027, 1, 11)),
                (2, date(2027, 1, 11), date(2027, 1, 17), due(2027, 1, 18)),
                # Ends on Tuesday: still due after that week's Sunday, not the day after.
                (3, date(2027, 1, 18), date(2027, 1, 19), due(2027, 1, 25)),
            ],
        )

    def test_the_number_of_days_comes_from_settings(self):
        weeks = plan_weeks(date(2027, 1, 4), date(2027, 1, 10), 3)
        self.assertEqual(weeks, [(1, date(2027, 1, 4), date(2027, 1, 10), due(2027, 1, 13))])

    def test_a_single_day_on_a_sunday_is_one_week(self):
        weeks = plan_weeks(date(2027, 1, 10), date(2027, 1, 10), 1)
        self.assertEqual(weeks, [(1, date(2027, 1, 10), date(2027, 1, 10), due(2027, 1, 11))])


if __name__ == "__main__":
    unittest.main()
