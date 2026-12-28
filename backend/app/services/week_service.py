"""What the diary and the timesheet share: the placement's weeks (R10, R39)."""

from datetime import date, datetime, timedelta, timezone
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.identity import get_student_for_user
from app.core.round_phase import BANGKOK
from app.models.internship import Internship
from app.models.student import Student
from app.models.timesheet import Timesheet
from app.models.weekly_diary import WeeklyDiary
from app.models.weekly_period import WeeklyPeriod
from app.services.mentor_invitation_service import THAI_MONTHS
from app.services.weekly_periods import plan_weeks


def refuse(code: str, message: str, status_code: int = 409) -> HTTPException:
    return HTTPException(status_code=status_code, detail={"code": code, "message": message})


def not_found() -> HTTPException:
    return HTTPException(status_code=404, detail="Not found")


def forbidden() -> HTTPException:
    return HTTPException(status_code=403, detail="Not your student")


def today() -> date:
    return datetime.now(BANGKOK).date()


def utc(value: datetime | None) -> datetime | None:
    """SQLite drops the zone; everything is stored as UTC."""
    if value is None or value.tzinfo:
        return value
    return value.replace(tzinfo=timezone.utc)


def is_late(submitted_at: datetime | None, period: WeeklyPeriod) -> bool:
    return submitted_at is not None and utc(submitted_at) > utc(period.student_deadline_at)


def require_same_version(row, seen: datetime) -> None:
    if utc(row.updated_at) != utc(seen):
        raise refuse("changed", "ข้อมูลถูกแก้หลังจากที่เปิดดู กรุณาโหลดใหม่")


def require_note(note: str | None) -> str:
    text = (note or "").strip()
    if not text:
        raise refuse("reason_required", "กรุณาระบุเหตุผล", 422)
    return text


def placement_of(db: Session, student_id: int) -> Internship | None:
    """The student's placement; a cancelled one no longer counts (R35)."""
    return (
        db.query(Internship)
        .filter(Internship.student_id == student_id, Internship.status != "cancelled")
        .order_by(Internship.placed_at.desc())
        .first()
    )


def writable_week(db: Session, current_user: dict, period_id: UUID) -> tuple[Student, WeeklyPeriod]:
    """The student's own week, open for writing."""
    student = get_student_for_user(db, current_user)
    internship = placement_of(db, student.id)
    period = db.get(WeeklyPeriod, period_id)
    if internship is None or period is None or period.internship_id != internship.internship_id:
        raise not_found()
    if internship.status != "placed":
        raise refuse("read_only", "การฝึกจบแล้ว ดูได้อย่างเดียว")
    if period.start_date > today():
        raise refuse("week_not_open", "ยังไม่ถึงสัปดาห์นี้")
    return student, period


def _thai_day(day: date) -> str:
    return f"{day.day} {THAI_MONTHS[day.month - 1]}"


def _monday(day: date) -> date:
    return day - timedelta(days=day.weekday())


def replan(db: Session, internship_id: UUID, start: date, end: date, deadline_days: int) -> None:
    """Fit a confirmed placement's weeks to new dates (R13, R39).

    A week with a diary or a timesheet, drafts too, may grow but never shrink or go.
    The rows are locked first, so a save that is under way is seen or waits.
    """
    rows = db.query(WeeklyPeriod).filter(WeeklyPeriod.internship_id == internship_id).with_for_update().all()
    used = {
        key for model in (WeeklyDiary, Timesheet)
        for (key,) in db.query(model.period_id).filter(model.internship_id == internship_id)
    }
    planned = {_monday(first): (number, first, last, due)
               for number, first, last, due in plan_weeks(start, end, deadline_days)}
    old = {_monday(row.start_date): row for row in rows}
    for monday, row in sorted(old.items()):
        week = planned.get(monday)
        if row.period_id in used and (week is None or week[1] > row.start_date or week[2] < row.end_date):
            side = (f"วันสิ้นสุดก่อน {_thai_day(row.end_date)}" if end < row.end_date
                    else f"วันเริ่มหลัง {_thai_day(row.start_date)}")
            raise refuse("week_has_work", f"สัปดาห์ {row.week_no} มีข้อมูลแล้ว เลื่อน{side} ไม่ได้")

    # Numbers move when the start moves; park them so the unique pair is never hit half way.
    for row in rows:
        row.week_no += 1000
    for monday, row in old.items():
        if monday not in planned:
            db.delete(row)
    db.flush()
    for monday, (number, first, last, due) in planned.items():
        row = old.get(monday)
        if row is None:
            db.add(WeeklyPeriod(internship_id=internship_id, week_no=number, start_date=first, end_date=last,
                                student_deadline_at=due.astimezone(timezone.utc)))
        else:
            row.week_no, row.start_date, row.end_date = number, first, last
