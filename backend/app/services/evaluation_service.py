"""Scoring: mentor, advisor and exam committee (R1, R12).

Rules tagged (Qn) are provisional until Night answers question n of the module 8
plan. Every save first takes the year's rubric lock (shared), so a rubric cannot
change under it. Committee saves then lock the session, the same row a timetable
change locks.
"""

from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.academic_year import current_academic_year
from app.core.grading import part_pct, round_pct
from app.core.identity import get_advisor_for_user, get_mentor_for_user
from app.core.round_phase import BANGKOK
from app.models.academic_year import AcademicYear
from app.models.advisor import Advisor
from app.models.advisor_assignment import AdvisorStudentAssignment
from app.models.exam import ExamCommittee, ExaminationRound, ExamSession, ExamSlot
from app.models.final_evaluation import (
    AdvisorFinalEvaluation, AdvisorScore, CommitteeEvaluation, CommitteeScore, MentorFinalEvaluation, MentorScore,
)
from app.models.internship import Internship
from app.models.mentor import Mentor
from app.models.mentor_assignment import MentorAssignment
from app.models.student import Student
from app.schemas.final_evaluation import (
    CommitteeInput, CommitteeSheet, CriterionScore, EvaluationForm, EvaluationInput, EvaluationList,
    EvaluationStudent, EvaluatorSummary, MemberSummary, RoundSummary, StudentEvaluations,
)
from app.schemas.grading import EvaluationWindow
from app.services import grading_service
from app.services.exam_service import _account_id, _names
from app.services.week_service import not_found, placement_of, refuse, require_note, utc

KINDS = {"mentor": (MentorFinalEvaluation, MentorScore), "advisor": (AdvisorFinalEvaluation, AdvisorScore),
         "committee": (CommitteeEvaluation, CommitteeScore)}
KEYS = {"mentor": "mentor_evaluation_id", "advisor": "advisor_evaluation_id",
        "committee": "committee_evaluation_id"}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _name(person) -> str:
    return f"{person.first_name or ''} {person.last_name or ''}".strip()


def _is_current(db: Session, academic_year_id: UUID) -> bool:
    year = current_academic_year(db)
    return year is not None and year.year_id == academic_year_id


def _require_current(db: Session, academic_year_id: UUID) -> None:
    """R12: a past year is read-only, whatever its window or a reopened draft says."""
    if not _is_current(db, academic_year_id):
        raise refuse("year_closed", "รอบปีนี้ปิดแล้ว แก้ไม่ได้")


def _percent(row, criteria) -> Decimal | None:
    """Out of 100, only for a submitted evaluation; not rounded."""
    if row is None or row.status != "submitted":
        return None
    maximum = {item.criterion_id: item.max_score for item in criteria}
    return part_pct((item.score, maximum[item.criterion_id]) for item in row.scores)


def _shown(value: Decimal | None) -> float | None:
    return None if value is None else float(round_pct([value]))  # two places, for display


def _criteria_out(criteria, row) -> list[CriterionScore]:
    scores = {} if row is None else {item.criterion_id: item.score for item in row.scores}
    return [CriterionScore(criterion_id=item.criterion_id, name=item.name, max_score=item.max_score,
                           score=scores.get(item.criterion_id)) for item in criteria]


def _apply(row, score_model, criteria, data: CommitteeInput, comment_needed: bool) -> None:
    """Write the scores as sent: a draft may be partial, a submission may not."""
    maximum = {item.criterion_id: item.max_score for item in criteria}
    given = {}
    for item in data.scores:
        if item.criterion_id not in maximum:
            raise refuse("unknown_criterion", "หัวข้อคะแนนเปลี่ยนไปแล้ว กรุณาโหลดใหม่", 422)
        if item.score is None:
            continue
        if item.score > maximum[item.criterion_id]:  # (Q32)
            raise refuse("score_range", "คะแนนเกินคะแนนเต็มของหัวข้อ", 422)
        given[item.criterion_id] = item.score
    if data.submit:
        if not criteria:
            raise refuse("rubric_empty", "เจ้าหน้าที่ภาควิชายังไม่ได้ตั้งหัวข้อคะแนน")
        if len(given) < len(criteria):
            raise refuse("incomplete", "กรอกคะแนนให้ครบทุกหัวข้อก่อนส่ง", 422)
        if comment_needed and not row.comment:  # (Q33)
            raise refuse("comment_required", "กรอกความเห็นก่อนส่ง", 422)
    # Changed in place: replacing rows would insert a criterion before deleting its old score.
    have = {item.criterion_id: item for item in row.scores}
    for criterion_id, item in have.items():
        if criterion_id not in given:
            row.scores.remove(item)
    for criterion_id, value in given.items():
        if criterion_id in have:
            have[criterion_id].score = value
        else:
            row.scores.append(score_model(criterion_id=criterion_id, score=value))
    row.updated_at = _now()
    if data.submit:
        row.status, row.submitted_at = "submitted", row.updated_at


def _commit(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError:  # two first saves at the same moment
        db.rollback()
        raise refuse("changed", "ข้อมูลถูกแก้พร้อมกัน กรุณาโหลดใหม่") from None


# -- mentor and advisor -------------------------------------------------------


def _mentored(db: Session, current_user: dict) -> dict[UUID, UUID]:
    """Placement -> the mentor record the active assignment names."""
    account = get_mentor_for_user(db, current_user).user_id
    return dict(db.query(MentorAssignment.internship_id, MentorAssignment.mentor_id).join(
        Mentor, Mentor.mentor_id == MentorAssignment.mentor_id).filter(
        Mentor.user_id == account, MentorAssignment.status == "active").all())


def _advised(db: Session, current_user: dict) -> dict[UUID, UUID]:
    """Placement -> this advisor, for students assigned to them now."""
    advisor = get_advisor_for_user(db, current_user)
    students = db.query(AdvisorStudentAssignment.student_id).filter(
        AdvisorStudentAssignment.advisor_id == advisor.advisor_id, AdvisorStudentAssignment.status == "active")
    placements = (placement_of(db, student_id) for (student_id,) in students.all())
    return {row.internship_id: advisor.advisor_id for row in placements if row is not None}


MINE = {"mentor": _mentored, "advisor": _advised}


def _placement(db: Session, internship_id: UUID) -> Internship:
    internship = db.get(Internship, internship_id)
    if internship is None or internship.status == "cancelled":
        raise not_found()
    return internship


def _find(db: Session, kind: str, internship_id: UUID, evaluator_id: UUID, lock: bool = False):
    model = KINDS[kind][0]
    query = db.query(model).filter(model.internship_id == internship_id,
                                   getattr(model, f"{kind}_id") == evaluator_id)
    return (query.populate_existing().with_for_update() if lock else query).first()


def _can_edit(row, window_open: bool) -> bool:
    if row is None:
        return window_open
    # (Q35) a reopened evaluation can be corrected after the window.
    return row.status == "draft" and (window_open or row.reopened_at is not None)


def _window(db: Session, academic_year_id: UUID) -> EvaluationWindow:
    year = db.get(AcademicYear, academic_year_id)
    opens_on, closes_on, is_open = grading_service.window_days(db, academic_year_id)
    return EvaluationWindow(year_be=year.year_be, opens_on=opens_on, closes_on=closes_on, is_open=is_open)


def _form(db: Session, kind: str, internship: Internship, row) -> EvaluationForm:
    year_id = internship.student.academic_year_id
    criteria = grading_service.rubric(db, year_id, kind)
    window = _window(db, year_id)
    return EvaluationForm(
        internship_id=internship.internship_id, student_code=internship.student.student_id,
        student_name=_name(internship.student), status=row and row.status, comment=row and row.comment,
        percent=_shown(_percent(row, criteria)),
        can_edit=_is_current(db, year_id) and _can_edit(row, window.is_open), window=window,
        criteria=_criteria_out(criteria, row))


def my_students(db: Session, current_user: dict, kind: str) -> EvaluationList:
    mine = MINE[kind](db, current_user)
    placements = db.query(Internship).options(joinedload(Internship.student)).join(
        Student, Student.id == Internship.student_id).filter(
        Internship.internship_id.in_(list(mine)), Internship.status != "cancelled").order_by(Student.student_id).all()
    year = grading_service._year(db)
    students = []
    for internship in placements:
        row = _find(db, kind, internship.internship_id, mine[internship.internship_id])
        students.append(EvaluationStudent(
            internship_id=internship.internship_id, student_code=internship.student.student_id,
            student_name=_name(internship.student), status=row and row.status))
    return EvaluationList(window=_window(db, year.year_id), students=students)


def my_form(db: Session, current_user: dict, kind: str, internship_id: UUID) -> EvaluationForm:
    mine = MINE[kind](db, current_user)
    if internship_id not in mine:
        raise not_found()
    internship = _placement(db, internship_id)
    return _form(db, kind, internship, _find(db, kind, internship_id, mine[internship_id]))


def save(db: Session, current_user: dict, kind: str, internship_id: UUID,
         data: EvaluationInput) -> tuple[EvaluationForm, UUID]:
    mine = MINE[kind](db, current_user)
    if internship_id not in mine:
        raise not_found()
    internship = _placement(db, internship_id)
    year_id = internship.student.academic_year_id
    _require_current(db, year_id)
    grading_service.lock_rubrics(db, year_id)
    model, score_model = KINDS[kind]
    row = _find(db, kind, internship_id, mine[internship_id], lock=True)
    if row is not None and row.status == "submitted":  # (Q6)
        raise refuse("already_submitted", "ส่งแบบประเมินแล้ว แก้ไม่ได้")
    if not _can_edit(row, grading_service.window_days(db, year_id)[2]):  # (Q34, Q36)
        raise refuse("window_closed", "อยู่นอกช่วงเปิดประเมิน")
    if row is None:
        row = model(internship_id=internship_id, status="draft", **{f"{kind}_id": mine[internship_id]})
        db.add(row)
    row.comment = data.comment or None
    _apply(row, score_model, grading_service.rubric(db, year_id, kind), data, comment_needed=True)
    _commit(db)
    return _form(db, kind, internship, row), getattr(row, KEYS[kind])


def counting(db: Session, internship: Internship):
    """(Q37) the evaluations that count now: the current mentor's and the current advisor's."""
    mentor_id = db.query(MentorAssignment.mentor_id).filter(
        MentorAssignment.internship_id == internship.internship_id, MentorAssignment.status == "active").scalar()
    advisor_id = db.query(AdvisorStudentAssignment.advisor_id).filter(
        AdvisorStudentAssignment.student_id == internship.student_id,
        AdvisorStudentAssignment.status == "active").scalar()
    return (mentor_id and _find(db, "mentor", internship.internship_id, mentor_id),
            advisor_id and _find(db, "advisor", internship.internship_id, advisor_id))


# -- exam committee -----------------------------------------------------------


def _members(session: ExamSession) -> list[ExamCommittee]:
    return sorted((row for row in session.members if row.removed_at is None),
                  key=lambda row: (row.committee_role != "chair", str(row.user_id)))


def _slot_evaluations(db: Session, slot_id: UUID) -> dict[UUID, CommitteeEvaluation]:
    """Committee row -> its evaluation of this slot."""
    return {row.committee_id: row
            for row in db.query(CommitteeEvaluation).filter(CommitteeEvaluation.slot_id == slot_id)}


def round_result(db: Session, slot: ExamSlot, criteria) -> Decimal | None:
    """(Q43) the mean of the current members' scores, once every one of them has submitted."""
    rows = _slot_evaluations(db, slot.slot_id)
    percents = [_percent(rows.get(member.committee_id), criteria) for member in _members(slot.session)]
    if not percents or None in percents:
        return None
    return round_pct(percents)


def _my_seat(db: Session, current_user: dict, slot_id: UUID) -> tuple[ExamSlot, ExamCommittee]:
    """A published time whose committee I am on; anything else does not exist for me."""
    account = _account_id(db, current_user)
    slot = db.get(ExamSlot, slot_id, populate_existing=True)
    if slot is None or slot.status != "scheduled" or slot.session.status != "published":
        raise not_found()
    seat = next((row for row in _members(slot.session) if row.user_id == account), None)
    if seat is None:
        raise not_found()
    return slot, seat


def _started(slot: ExamSlot) -> bool:
    return _now() >= datetime.combine(slot.session.exam_date, slot.start_time, BANGKOK)


def _sheet(db: Session, slot: ExamSlot, seat: ExamCommittee) -> CommitteeSheet:
    session = slot.session
    criteria = grading_service.rubric(db, session.round.academic_year_id, "committee", session.examination_round_id)
    row = _slot_evaluations(db, slot.slot_id).get(seat.committee_id)
    student = slot.internship.student
    result = round_result(db, slot, criteria) if seat.committee_role == "chair" else None  # (R12)
    return CommitteeSheet(
        slot_id=slot.slot_id, student_code=student.student_id, student_name=_name(student),
        round_name=session.round.name, status=row and row.status, percent=_shown(_percent(row, criteria)),
        can_score=(_is_current(db, session.round.academic_year_id) and _started(slot)
                   and (row is None or row.status == "draft")),
        criteria=_criteria_out(criteria, row), round_result=None if result is None else float(result))


def committee_sheet(db: Session, current_user: dict, slot_id: UUID) -> CommitteeSheet:
    return _sheet(db, *_my_seat(db, current_user, slot_id))


def committee_save(db: Session, current_user: dict, slot_id: UUID,
                   data: CommitteeInput) -> tuple[CommitteeSheet, UUID]:
    slot, _ = _my_seat(db, current_user, slot_id)
    year_id = slot.session.round.academic_year_id
    _require_current(db, year_id)
    grading_service.lock_rubrics(db, year_id)
    db.query(ExamSession.exam_session_id).filter(
        ExamSession.exam_session_id == slot.exam_session_id).with_for_update().all()
    db.expire_all()
    slot, seat = _my_seat(db, current_user, slot_id)  # again: the timetable may have moved meanwhile
    if not _started(slot):  # (Q38)
        raise refuse("not_started", "ให้คะแนนได้เมื่อถึงเวลาสอบ")
    row = _slot_evaluations(db, slot_id).get(seat.committee_id)
    if row is not None and row.status == "submitted":
        raise refuse("already_submitted", "ส่งคะแนนแล้ว แก้ไม่ได้")
    if row is None:
        row = CommitteeEvaluation(slot_id=slot_id, committee_id=seat.committee_id, status="draft")
        db.add(row)
    criteria = grading_service.rubric(db, year_id, "committee", slot.examination_round_id)
    _apply(row, CommitteeScore, criteria, data, comment_needed=False)  # (Q40)
    _commit(db)
    return _sheet(db, slot, seat), row.committee_evaluation_id


# -- staff --------------------------------------------------------------------


def _summary(row, name: str, criteria, key: str) -> dict:
    return {"evaluation_id": row and getattr(row, key), "name": name, "status": row and row.status,
            "percent": _shown(_percent(row, criteria))}


def _round_summary(db: Session, round_: ExaminationRound, slot: ExamSlot | None, criteria) -> RoundSummary:
    if slot is None:
        return RoundSummary(round_id=round_.round_id, round_name=round_.name, slot_id=None, percent=None, members=[])
    rows = _slot_evaluations(db, slot.slot_id)
    members = _members(slot.session)
    names = _names(db, [member.user_id for member in members])
    result = round_result(db, slot, criteria)
    return RoundSummary(
        round_id=round_.round_id, round_name=round_.name, slot_id=slot.slot_id,
        percent=None if result is None else float(result),
        members=[MemberSummary(committee_role=member.committee_role, **_summary(
            rows.get(member.committee_id), names.get(member.user_id, ""), criteria, KEYS["committee"]))
            for member in members])


def overview(db: Session) -> list[StudentEvaluations]:
    """Every placement of the current year. A few queries per student: a department's worth is small."""
    year = grading_service._year(db)
    rubrics = {kind: grading_service.rubric(db, year.year_id, kind) for kind in ("mentor", "advisor")}
    rounds = db.query(ExaminationRound).filter(ExaminationRound.academic_year_id == year.year_id).order_by(
        ExaminationRound.round_order).all()
    committee = {row.round_id: grading_service.rubric(db, year.year_id, "committee", row.round_id) for row in rounds}
    placements = db.query(Internship).join(Student, Student.id == Internship.student_id).filter(
        Student.academic_year_id == year.year_id, Internship.status != "cancelled").order_by(Student.student_id).all()
    result = []
    for internship in placements:
        evaluations = dict(zip(("mentor", "advisor"), counting(db, internship)))
        assigned = {
            "mentor": db.query(Mentor).join(MentorAssignment, MentorAssignment.mentor_id == Mentor.mentor_id).filter(
                MentorAssignment.internship_id == internship.internship_id,
                MentorAssignment.status == "active").first(),
            "advisor": db.query(Advisor).join(
                AdvisorStudentAssignment, AdvisorStudentAssignment.advisor_id == Advisor.advisor_id).filter(
                AdvisorStudentAssignment.student_id == internship.student_id,
                AdvisorStudentAssignment.status == "active").first(),
        }
        parts = {
            kind: None if person is None else EvaluatorSummary(
                **_summary(evaluations[kind], _name(person), rubrics[kind], KEYS[kind]))
            for kind, person in assigned.items()
        }
        slots = {row.examination_round_id: row for row in db.query(ExamSlot).filter(
            ExamSlot.internship_id == internship.internship_id, ExamSlot.status == "scheduled")}
        result.append(StudentEvaluations(
            internship_id=internship.internship_id, student_code=internship.student.student_id,
            student_name=_name(internship.student), mentor=parts["mentor"], advisor=parts["advisor"],
            rounds=[_round_summary(db, round_, slots.get(round_.round_id), committee[round_.round_id])
                    for round_ in rounds]))
    return result


def reopen(db: Session, kind: str, evaluation_id: UUID, reason: str | None) -> tuple[str, UUID]:
    """(Q7, Q35) staff only; module 8c adds: not after the grade is published."""
    model = KINDS[kind][0]
    row = db.query(model).filter(getattr(model, KEYS[kind]) == evaluation_id).with_for_update().first()
    if row is None:
        raise not_found()
    internship_id = db.get(ExamSlot, row.slot_id).internship_id if kind == "committee" else row.internship_id
    _require_current(db, db.get(Internship, internship_id).student.academic_year_id)
    reason = require_note(reason)
    if row.status != "submitted":
        raise refuse("not_submitted", "ยังไม่ได้ส่ง จึงไม่ต้องเปิดให้แก้")
    row.status, row.reopened_at, row.submitted_at = "draft", _now(), None
    row.updated_at = row.reopened_at
    _commit(db)
    return reason, internship_id
