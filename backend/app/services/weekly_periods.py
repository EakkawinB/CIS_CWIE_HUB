"""The weeks a placement is split into (R10). Pure: no database."""

from datetime import date, datetime, time, timedelta

from app.core.round_phase import BANGKOK


def plan_weeks(start: date, end: date, deadline_days: int) -> list[tuple[int, date, date, datetime]]:
    """(week number, first day, last day, due at) from Monday to Sunday.

    The first and last weeks are cut to the real dates. Work is due at 23:59
    Bangkok time ``deadline_days`` after the week's Sunday, also for a cut week.
    """
    weeks = []
    first = start
    while first <= end:
        sunday = first + timedelta(days=6 - first.weekday())
        due = datetime.combine(sunday + timedelta(days=deadline_days), time(23, 59), BANGKOK)
        weeks.append((len(weeks) + 1, first, min(sunday, end), due))
        first = sunday + timedelta(days=1)
    return weeks
