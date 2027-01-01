"""Grading settings of the current year: scheme, rubrics and the evaluation window (R1, R12).

Rules tagged (Qn) are provisional until Night answers question n of the module 8 plan.
"""

from datetime import date, datetime, time, timedelta, timezone
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.academic_year import current_academic_year
from app.core.round_phase import BANGKOK
from app.models.academic_year import AcademicYear
from app.models.cwie_setting import CwieSetting
from app.models.exam import ExaminationRound
from app.models.final_evaluation import AdvisorScore, CommitteeScore, MentorScore
from app.models.grading import EvaluationCriterion, GradeThreshold, GradingScheme
from app.schemas.grading import (
    Criterion, CriterionChange, CriterionInput, EvaluationWindow, Scheme, SchemeInput,
)
from app.services.week_service import not_found, refuse


def _year(db: Session) -> AcademicYear:
    year = current_academic_year(db)
    if year is None:
        raise refuse("no_current_year", "ยังไม่ได้ตั้งรอบปีการศึกษาปัจจุบัน", 404)
    return year


def lock_rubrics(db: Session, academic_year_id: UUID, editing: bool = False) -> None:
    """Scorers share the year's row; a rubric edit takes it alone, so a rubric cannot change mid-save."""
    lock = {"key_share": True} if editing else {"read": True}  # FOR NO KEY UPDATE / FOR SHARE
    db.query(AcademicYear.year_id).filter(AcademicYear.year_id == academic_year_id).with_for_update(**lock).all()


def _commit(db: Session, code: str, message: str) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise refuse(code, message) from None


# -- scheme ------------------------------------------------------------------


def _scheme_row(db: Session, academic_year_id: UUID) -> GradingScheme | None:
    return db.query(GradingScheme).filter(GradingScheme.academic_year_id == academic_year_id).first()


def _scheme_out(year: AcademicYear, row: GradingScheme | None) -> Scheme:
    if row is None:
        return Scheme(year_be=year.year_be)
    return Scheme(
        year_be=year.year_be, mentor_weight=row.mentor_weight, advisor_weight=row.advisor_weight,
        exam_pass_mark=row.exam_pass_mark, exam_pass_rule=row.exam_pass_rule,
        thresholds={item.grade: item.min_score for item in sorted(
            row.thresholds, key=lambda item: item.min_score, reverse=True)},
    )


def get_scheme(db: Session) -> Scheme:
    year = _year(db)
    return _scheme_out(year, _scheme_row(db, year.year_id))


def save_scheme(db: Session, data: SchemeInput) -> Scheme:
    # (Q30) module 8c locks this once a grade of the year is published.
    year = _year(db)
    row = _scheme_row(db, year.year_id)
    if row is None:
        row = GradingScheme(academic_year_id=year.year_id)
        db.add(row)
    row.mentor_weight, row.advisor_weight = data.mentor_weight, data.advisor_weight
    row.exam_pass_mark, row.exam_pass_rule = data.exam_pass_mark, data.exam_pass_rule
    row.updated_at = datetime.now(timezone.utc)
    # Changed in place: replacing the rows would insert a grade before deleting its old one.
    have = {item.grade: item for item in row.thresholds}
    for grade, minimum in data.thresholds.items():
        if grade in have:
            have[grade].min_score = minimum
        else:
            row.thresholds.append(GradeThreshold(grade=grade, min_score=minimum))
    _commit(db, "changed", "ข้อมูลถูกแก้พร้อมกัน กรุณาโหลดใหม่")
    return _scheme_out(year, row)


# -- rubrics -----------------------------------------------------------------

SCORES = {"mentor": MentorScore, "advisor": AdvisorScore, "committee": CommitteeScore}


def _criterion_out(row: EvaluationCriterion, locked: bool = False) -> Criterion:
    return Criterion(
        criterion_id=row.criterion_id, evaluation_type=row.evaluation_type, round_id=row.examination_round_id,
        name=row.name, max_score=row.max_score, sort_order=row.sort_order, locked=locked)


def rubric(db: Session, academic_year_id: UUID, evaluation_type: str,
           round_id: UUID | None = None) -> list[EvaluationCriterion]:
    return db.query(EvaluationCriterion).filter(
        EvaluationCriterion.academic_year_id == academic_year_id,
        EvaluationCriterion.evaluation_type == evaluation_type,
        EvaluationCriterion.examination_round_id == round_id,
    ).order_by(EvaluationCriterion.sort_order, EvaluationCriterion.name).all()


def rubric_locked(db: Session, academic_year_id: UUID, evaluation_type: str, round_id: UUID | None) -> bool:
    """(Q30) once anyone has scored against a rubric, only names and order change."""
    score = SCORES[evaluation_type]
    ids = [row.criterion_id for row in rubric(db, academic_year_id, evaluation_type, round_id)]
    return db.query(score.id).filter(score.criterion_id.in_(ids)).first() is not None


def _require_unscored(db: Session, academic_year_id: UUID, evaluation_type: str, round_id: UUID | None) -> None:
    if rubric_locked(db, academic_year_id, evaluation_type, round_id):
        raise refuse("rubric_locked", "มีคะแนนตามเกณฑ์นี้แล้ว เพิ่ม ลบ หรือแก้คะแนนเต็มไม่ได้")


def list_criteria(db: Session) -> list[Criterion]:
    year = _year(db)
    rows = db.query(EvaluationCriterion).filter(EvaluationCriterion.academic_year_id == year.year_id).order_by(
        EvaluationCriterion.evaluation_type, EvaluationCriterion.sort_order, EvaluationCriterion.name)
    locked = {}
    result = []
    for row in rows:
        key = (row.evaluation_type, row.examination_round_id)
        if key not in locked:
            locked[key] = rubric_locked(db, year.year_id, *key)
        result.append(_criterion_out(row, locked[key]))
    return result


def _require_new_name(db: Session, row: EvaluationCriterion, name: str) -> None:
    query = db.query(EvaluationCriterion.criterion_id).filter(
        EvaluationCriterion.academic_year_id == row.academic_year_id,
        EvaluationCriterion.evaluation_type == row.evaluation_type,
        EvaluationCriterion.examination_round_id == row.examination_round_id,
        func.lower(EvaluationCriterion.name) == name.lower())
    if row.criterion_id is not None:
        query = query.filter(EvaluationCriterion.criterion_id != row.criterion_id)
    if query.first():
        raise refuse("name_taken", "มีหัวข้อชื่อนี้แล้ว")


def _criterion(db: Session, criterion_id: UUID) -> EvaluationCriterion:
    row = db.get(EvaluationCriterion, criterion_id)
    if row is None or row.academic_year_id != _year(db).year_id:
        raise not_found()
    return row


def create_criterion(db: Session, data: CriterionInput) -> Criterion:
    year = _year(db)
    lock_rubrics(db, year.year_id, editing=True)
    if data.round_id is not None:
        round_ = db.get(ExaminationRound, data.round_id)
        if round_ is None or round_.academic_year_id != year.year_id:
            raise not_found()
    row = EvaluationCriterion(
        academic_year_id=year.year_id, evaluation_type=data.evaluation_type, examination_round_id=data.round_id)
    _require_unscored(db, year.year_id, data.evaluation_type, data.round_id)
    _require_new_name(db, row, data.name)
    row.name, row.max_score, row.sort_order = data.name, data.max_score, data.sort_order
    db.add(row)
    _commit(db, "name_taken", "มีหัวข้อชื่อนี้แล้ว")
    return _criterion_out(row)


def _kept(row: EvaluationCriterion) -> dict:
    """What the audit row remembers of a criterion."""
    return {"name": row.name, "max_score": float(row.max_score), "sort_order": row.sort_order}


def update_criterion(db: Session, criterion_id: UUID, data: CriterionChange) -> tuple[Criterion, dict]:
    row = _criterion(db, criterion_id)
    lock_rubrics(db, row.academic_year_id, editing=True)
    locked = rubric_locked(db, row.academic_year_id, row.evaluation_type, row.examination_round_id)
    if locked and data.max_score != row.max_score:
        raise refuse("rubric_locked", "มีคะแนนตามเกณฑ์นี้แล้ว เพิ่ม ลบ หรือแก้คะแนนเต็มไม่ได้")
    _require_new_name(db, row, data.name)
    old = _kept(row)
    row.name, row.max_score, row.sort_order = data.name, data.max_score, data.sort_order
    row.updated_at = datetime.now(timezone.utc)
    _commit(db, "name_taken", "มีหัวข้อชื่อนี้แล้ว")
    return _criterion_out(row, locked), {"old": old, "new": _kept(row)}


def delete_criterion(db: Session, criterion_id: UUID) -> dict:
    row = _criterion(db, criterion_id)
    lock_rubrics(db, row.academic_year_id, editing=True)
    _require_unscored(db, row.academic_year_id, row.evaluation_type, row.examination_round_id)
    old = {**_kept(row), "evaluation_type": row.evaluation_type,
           "round_id": row.examination_round_id and str(row.examination_round_id)}
    db.delete(row)
    _commit(db, "rubric_locked", "มีคะแนนตามเกณฑ์นี้แล้ว เพิ่ม ลบ หรือแก้คะแนนเต็มไม่ได้")
    return {"old": old}


# -- evaluation window -------------------------------------------------------


def _local_day(moment: datetime) -> date:
    # timestamptz comes back aware from Postgres; SQLite (tests) drops the zone.
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(BANGKOK).date()


def _setting(db: Session, academic_year_id: UUID) -> CwieSetting | None:
    return db.query(CwieSetting).filter(CwieSetting.academic_year_id == academic_year_id).first()


def window_days(db: Session, academic_year_id: UUID) -> tuple[date | None, date | None, bool]:
    """(first day, last day, open now). (Q34) no window means closed."""
    setting = _setting(db, academic_year_id)
    if setting is None or setting.evaluation_opens_at is None or setting.evaluation_closes_at is None:
        return None, None, False
    opens_on = _local_day(setting.evaluation_opens_at)
    closes_on = _local_day(setting.evaluation_closes_at) - timedelta(days=1)  # stored as the next midnight
    return opens_on, closes_on, opens_on <= datetime.now(BANGKOK).date() <= closes_on


def get_window(db: Session) -> EvaluationWindow:
    year = _year(db)
    opens_on, closes_on, is_open = window_days(db, year.year_id)
    return EvaluationWindow(year_be=year.year_be, opens_on=opens_on, closes_on=closes_on, is_open=is_open)


def set_window(db: Session, opens_on: date | None, closes_on: date | None) -> tuple[EvaluationWindow, dict]:
    if (opens_on is None) != (closes_on is None):
        raise refuse("both_dates", "กรอกวันเปิดและวันปิดให้ครบทั้งสองช่อง", 422)
    if opens_on is not None and closes_on < opens_on:
        raise refuse("date_order", "วันปิดประเมินต้องไม่ก่อนวันเปิด", 422)
    year = _year(db)
    old = window_days(db, year.year_id)[:2]
    setting = _setting(db, year.year_id)
    if setting is None:
        setting = CwieSetting(academic_year_id=year.year_id)
        db.add(setting)
    start = lambda day: datetime.combine(day, time(), BANGKOK).astimezone(timezone.utc)
    setting.evaluation_opens_at = None if opens_on is None else start(opens_on)
    setting.evaluation_closes_at = None if closes_on is None else start(closes_on + timedelta(days=1))
    _commit(db, "changed", "ข้อมูลถูกแก้พร้อมกัน กรุณาโหลดใหม่")
    days = lambda pair: {"opens_on": pair[0] and pair[0].isoformat(), "closes_on": pair[1] and pair[1].isoformat()}
    return get_window(db), {"old": days(old), "new": days((opens_on, closes_on))}
