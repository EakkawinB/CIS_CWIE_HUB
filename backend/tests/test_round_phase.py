"""Module 2f: round phases computed from the real co-op dates (CLAUDE.md R21).

Pure functions only: nothing here reads a database. Times are Asia/Bangkok.
"""

import unittest
from datetime import date, datetime, timedelta, timezone
from uuid import uuid4

from fastapi import HTTPException

from app.core import round_phase as rp
from app.core.round_phase import Extension, RoundDates

BKK = rp.BANGKOK
UTC = timezone.utc


def bkk(y, m, d, hh=12, mm=0):
    return datetime(y, m, d, hh, mm, tzinfo=BKK)


# One round: registration 5-20 Jan, co-op 1 Mar - 31 Jul, wrap-up 14 days.
DATES = RoundDates(
    registration_opens_at=bkk(2027, 1, 5, 0, 0),
    registration_closes_at=bkk(2027, 1, 20, 23, 59),
    coop_starts_on=date(2027, 3, 1),
    coop_ends_on=date(2027, 7, 31),
    wrap_up_days=14,
)
LAST_DAY = date(2027, 8, 14)  # coop_ends_on + 14


class PhaseTests(unittest.TestCase):
    def phase(self, when, **kw):
        return rp.current_phase(DATES, now=when, **kw)

    def test_every_phase_in_order(self):
        steps = [
            (bkk(2027, 1, 4, 23, 59), "upcoming"),
            (bkk(2027, 1, 5, 0, 0), "registration"),
            (bkk(2027, 1, 20, 23, 58), "registration"),
            (bkk(2027, 1, 20, 23, 59), "preparing"),
            (bkk(2027, 2, 28, 23, 59), "preparing"),
            (bkk(2027, 3, 1, 0, 0), "in_progress"),
            (bkk(2027, 7, 31, 23, 59), "in_progress"),
            (bkk(2027, 8, 1, 0, 0), "wrap_up"),
            (bkk(2027, 8, 14, 23, 59), "wrap_up"),
            (bkk(2027, 8, 15, 0, 0), "closed"),
            (bkk(2030, 1, 1), "closed"),
        ]
        for when, expected in steps:
            with self.subTest(when=when.isoformat()):
                self.assertEqual(self.phase(when), expected)

    def test_days_are_bangkok_days_not_utc_days(self):
        # 2027-07-31 17:30 UTC is already 1 Aug 00:30 in Bangkok: wrap-up.
        self.assertEqual(self.phase(datetime(2027, 7, 31, 17, 30, tzinfo=UTC)), "wrap_up")
        # 2027-08-14 16:59 UTC is still 14 Aug 23:59 in Bangkok: last wrap-up day.
        self.assertEqual(self.phase(datetime(2027, 8, 14, 16, 59, tzinfo=UTC)), "wrap_up")
        self.assertEqual(self.phase(datetime(2027, 8, 14, 17, 0, tzinfo=UTC)), "closed")

    def test_a_naive_time_is_refused(self):
        with self.assertRaises(ValueError):
            rp.current_phase(DATES, now=datetime(2027, 3, 1, 12, 0))

    def test_wrap_up_length_is_a_setting(self):
        for days, last in ((0, date(2027, 7, 31)), (1, date(2027, 8, 1)), (30, date(2027, 8, 30))):
            dates = RoundDates(**{**DATES.__dict__, "wrap_up_days": days})
            with self.subTest(days=days):
                self.assertEqual(rp.wrap_up_last_day(dates), last)
                self.assertEqual(rp.current_phase(dates, now=bkk(last.year, last.month, last.day, 23, 59))
                                 , "in_progress" if days == 0 else "wrap_up")
                after = last + timedelta(days=1)
                self.assertEqual(rp.current_phase(dates, now=bkk(after.year, after.month, after.day, 0, 0)), "closed")

    def test_missing_dates_mean_unconfigured_not_closed(self):
        self.assertEqual(rp.current_phase(RoundDates(), now=bkk(2027, 1, 1)), "unconfigured")
        no_end = RoundDates(**{**DATES.__dict__, "coop_ends_on": None})
        self.assertEqual(rp.current_phase(no_end, now=bkk(2030, 1, 1)), "unconfigured")
        no_registration = RoundDates(coop_starts_on=date(2027, 3, 1), coop_ends_on=date(2027, 7, 31))
        self.assertEqual(rp.current_phase(no_registration, now=bkk(2027, 1, 1)), "unconfigured")
        # With the co-op dates alone the later phases are still known.
        self.assertEqual(rp.current_phase(no_registration, now=bkk(2027, 4, 1)), "in_progress")
        self.assertEqual(rp.current_phase(no_registration, now=bkk(2028, 1, 1)), "closed")

    def test_days_left_in_wrap_up(self):
        self.assertEqual(rp.wrap_up_days_left(DATES, now=bkk(2027, 8, 1, 9)), 14)
        # Today counts: the last day still shows 1 day left, the day after is closed.
        self.assertEqual(rp.wrap_up_days_left(DATES, now=bkk(2027, 8, 14, 9)), 1)
        self.assertIsNone(rp.wrap_up_days_left(DATES, now=bkk(2027, 7, 1)))
        self.assertIsNone(rp.wrap_up_days_left(DATES, now=bkk(2027, 8, 20)))


class ValidationTests(unittest.TestCase):
    def test_a_good_round_passes(self):
        rp.validate_round_dates(DATES)

    def test_the_order_is_enforced(self):
        bad = [
            dict(registration_closes_at=bkk(2027, 3, 1, 0, 0)),          # closes on the start day
            dict(registration_closes_at=bkk(2027, 4, 1)),                # closes after start
            dict(registration_opens_at=bkk(2027, 1, 21)),                # opens after it closes
            dict(coop_ends_on=date(2027, 3, 1)),                         # ends on the start day
            dict(coop_ends_on=date(2027, 2, 1)),                         # ends before it starts
            dict(wrap_up_days=-1),
        ]
        for change in bad:
            with self.subTest(change=change), self.assertRaises(ValueError):
                rp.validate_round_dates(RoundDates(**{**DATES.__dict__, **change}))


class ExtensionTests(unittest.TestCase):
    USER = uuid4()
    OTHER = uuid4()

    def ext(self, until, user=None, granted=None):
        return Extension(user_id=user, extended_until=until,
                         granted_at=granted or datetime(2027, 8, 1, tzinfo=UTC))

    def phase(self, when, exts, user):
        return rp.current_phase(DATES, now=when, extensions=exts, user_id=user)

    def test_a_whole_round_extension_moves_the_end_for_everyone(self):
        exts = [self.ext(date(2027, 8, 31))]
        for user in (self.USER, self.OTHER, None):
            self.assertEqual(self.phase(bkk(2027, 8, 25), exts, user), "wrap_up")
            self.assertEqual(self.phase(bkk(2027, 9, 1), exts, user), "closed")
        self.assertEqual(rp.wrap_up_last_day(DATES, exts), date(2027, 8, 31))

    def test_the_latest_whole_round_row_wins_even_when_it_shortens(self):
        older = self.ext(date(2027, 9, 30), granted=datetime(2027, 8, 1, tzinfo=UTC))
        newer = self.ext(date(2027, 8, 20), granted=datetime(2027, 8, 5, tzinfo=UTC))
        self.assertEqual(rp.wrap_up_last_day(DATES, [older, newer]), date(2027, 8, 20))
        self.assertEqual(rp.wrap_up_last_day(DATES, [newer, older]), date(2027, 8, 20))

    def test_an_extension_never_ends_the_round_before_its_normal_end(self):
        early = self.ext(date(2027, 8, 1))
        self.assertEqual(rp.wrap_up_last_day(DATES, [early]), LAST_DAY)
        self.assertEqual(self.phase(bkk(2027, 8, 10), [early], self.USER), "wrap_up")

    def test_a_per_person_extension_helps_only_that_person(self):
        exts = [self.ext(date(2027, 9, 15), user=self.USER)]
        self.assertEqual(self.phase(bkk(2027, 9, 1), exts, self.USER), "wrap_up")
        self.assertEqual(self.phase(bkk(2027, 9, 1), exts, self.OTHER), "closed")
        self.assertEqual(self.phase(bkk(2027, 9, 1), exts, None), "closed")
        self.assertEqual(self.phase(bkk(2027, 9, 16), exts, self.USER), "closed")

    def test_per_person_is_the_later_of_their_own_date_and_the_round_end(self):
        exts = [self.ext(date(2027, 9, 30)), self.ext(date(2027, 9, 10), user=self.USER)]
        # The round runs to 30 Sep, so the person's earlier date changes nothing.
        self.assertEqual(self.phase(bkk(2027, 9, 20), exts, self.USER), "wrap_up")
        self.assertEqual(rp.wrap_up_last_day(DATES, exts, self.USER), date(2027, 9, 30))

    def test_the_latest_per_person_row_wins(self):
        exts = [
            self.ext(date(2027, 9, 30), user=self.USER, granted=datetime(2027, 8, 1, tzinfo=UTC)),
            self.ext(date(2027, 9, 1), user=self.USER, granted=datetime(2027, 8, 9, tzinfo=UTC)),
        ]
        self.assertEqual(rp.wrap_up_last_day(DATES, exts, self.USER), date(2027, 9, 1))

    def test_an_extension_does_not_change_the_phases_before_the_end(self):
        exts = [self.ext(date(2027, 12, 31), user=self.USER)]
        self.assertEqual(self.phase(bkk(2027, 6, 1), exts, self.USER), "in_progress")
        self.assertEqual(self.phase(bkk(2027, 2, 1), exts, self.USER), "preparing")

    def test_a_datetime_extension_is_read_as_a_bangkok_day(self):
        # 2027-08-31 17:30 UTC is 1 Sep in Bangkok: that is the last day.
        exts = [self.ext(datetime(2027, 8, 31, 17, 30, tzinfo=UTC))]
        self.assertEqual(rp.wrap_up_last_day(DATES, exts), date(2027, 9, 1))


class WriteRuleTests(unittest.TestCase):
    def test_only_closed_blocks_and_only_for_student_mentor_advisor(self):
        for role in ("student", "mentor", "advisor"):
            self.assertTrue(rp.is_read_only("closed", role), role)
            for phase in ("upcoming", "registration", "preparing", "in_progress", "wrap_up", "unconfigured"):
                self.assertFalse(rp.is_read_only(phase, role), (role, phase))
        for role in ("staff", "admin"):
            self.assertFalse(rp.is_read_only("closed", role), role)

    def test_a_legacy_role_name_is_normalised(self):
        self.assertTrue(rp.is_read_only("closed", "teacher"))

    def test_the_guard_raises_a_clear_error_when_closed(self):
        with self.assertRaises(HTTPException) as ctx:
            rp.ensure_writable("closed", "student")
        self.assertEqual(ctx.exception.status_code, 403)
        self.assertEqual(ctx.exception.detail["code"], "round_closed")
        self.assertIn("read-only", ctx.exception.detail["message"].lower())

    def test_the_guard_lets_everything_else_through(self):
        rp.ensure_writable("wrap_up", "student")
        rp.ensure_writable("closed", "staff")
        rp.ensure_writable("closed", "admin")
        rp.ensure_writable("unconfigured", "student")

    def test_the_whole_check_for_one_person(self):
        with self.assertRaises(HTTPException):
            rp.ensure_round_writable(DATES, role="student", now=bkk(2028, 1, 1))
        rp.ensure_round_writable(DATES, role="staff", now=bkk(2028, 1, 1))
        user = uuid4()
        exts = [Extension(user_id=user, extended_until=date(2028, 2, 1), granted_at=datetime(2027, 8, 1, tzinfo=UTC))]
        rp.ensure_round_writable(DATES, role="student", now=bkk(2028, 1, 1), extensions=exts, user_id=user)


if __name__ == "__main__":
    unittest.main()
