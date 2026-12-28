"""The student's week-by-week view and the minimum-hours setting (R10, R39)."""

from sqlalchemy.orm import Session

from app.core.academic_year import current_academic_year
from app.core.identity import get_student_for_user
from app.models.cwie_setting import CwieSetting
from app.models.timesheet import Timesheet
from app.models.weekly_diary import WeeklyDiary
from app.models.weekly_period import WeeklyPeriod
from app.schemas.weekly_diary import HoursSettings, WeekResponse, WeeksResponse
from app.services import timesheet_service, weekly_diary_service
from app.services.week_service import placement_of, refuse, today, utc


def my_weeks(db: Session, current_user: dict) -> WeeksResponse:
    """Every week of the student's placement with what was written for it."""
    student = get_student_for_user(db, current_user)
    minimum = db.query(CwieSetting.min_total_hours).filter(
        CwieSetting.academic_year_id == student.academic_year_id).scalar()
    internship = placement_of(db, student.id)
    if internship is None:
        return WeeksResponse(internship_id=None, writable=False, confirmed_hours=0,
                             min_total_hours=minimum, weeks=[])
    key = internship.internship_id
    diaries = {row.period_id: row for row in db.query(WeeklyDiary).filter(WeeklyDiary.internship_id == key)}
    sheets = {row.period_id: row for row in db.query(Timesheet).filter(Timesheet.internship_id == key)}
    now = today()
    weeks = [
        WeekResponse(
            period_id=p.period_id, week_no=p.week_no, start_date=p.start_date, end_date=p.end_date,
            due_at=utc(p.student_deadline_at), open=p.start_date <= now,
            diary=weekly_diary_service.response(diaries[p.period_id]) if p.period_id in diaries else None,
            timesheet=timesheet_service.response(sheets[p.period_id]) if p.period_id in sheets else None,
        )
        for p in db.query(WeeklyPeriod).filter(WeeklyPeriod.internship_id == key).order_by(WeeklyPeriod.week_no)
    ]
    return WeeksResponse(internship_id=key, writable=internship.status == "placed",
                         confirmed_hours=timesheet_service.confirmed_hours(db, key),
                         min_total_hours=minimum, weeks=weeks)


def _setting(db: Session):
    year = current_academic_year(db)
    if year is None:
        raise refuse("no_current_year", "ยังไม่ได้ตั้งรอบปีการศึกษาปัจจุบัน", 404)
    return year, db.query(CwieSetting).filter(CwieSetting.academic_year_id == year.year_id).first()


def get_hours_settings(db: Session) -> HoursSettings:
    _, setting = _setting(db)
    return HoursSettings(min_total_hours=setting.min_total_hours if setting else None)


def set_hours_settings(db: Session, current_user: dict, data: HoursSettings) -> tuple[HoursSettings, dict]:
    year, setting = _setting(db)
    if setting is None:
        setting = CwieSetting(academic_year_id=year.year_id)
        db.add(setting)
    old = setting.min_total_hours
    setting.min_total_hours = data.min_total_hours
    db.commit()
    return data, {"old": old, "new": data.min_total_hours}
