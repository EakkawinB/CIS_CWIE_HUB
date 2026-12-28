"""What the diary and the timesheet share: the placement's weeks (R10, R39)."""

from datetime import date, datetime, timezone
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.identity import get_student_for_user
from app.core.round_phase import BANGKOK
from app.models.internship import Internship
from app.models.student import Student
from app.models.weekly_period import WeeklyPeriod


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
