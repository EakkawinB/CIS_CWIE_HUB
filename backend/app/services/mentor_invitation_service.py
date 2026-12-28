"""Inviting a mentor and accepting the invitation (CLAUDE.md R5, R10, R12, R32, R36).

Order of row locks, here and in ``cancel_placement``: the internship first, then
the invitation. Only the SHA-256 of an emailed token is stored.
"""

import hashlib
import logging
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.config import settings
from app.core.identity import get_staff_for_user, get_student_for_user
from app.core.rbac import ROLE_MENTOR, normalize_role
from app.core.round_phase import BANGKOK
from app.models.advisor_assignment import AdvisorStudentAssignment
from app.models.internship import Internship
from app.models.mentor import Mentor
from app.models.mentor_assignment import MentorAssignment
from app.models.mentor_invitation import OPEN_INVITATION_STATUSES, MentorInvitation
from app.models.position import Position
from app.models.student import Student
from app.models.user import User
from app.models.user_role import UserRole
from app.schemas.mentor_invitation import (
    InvitationRow,
    InvitationView,
    MentorDetails,
    StudentInvitation,
    StudentMentor,
    StudentMentorResponse,
)
from app.services.role_service import roles_for_user

logger = logging.getLogger(__name__)

# Two requests that raced to a unique rule: what to tell the loser.
ALREADY_OPEN = {"uq_mentor_invitations_open_internship": ("invitation_open", "ส่งข้อมูลพี่เลี้ยงไปแล้ว")}
ACCEPT_COLLISIONS = {
    "uq_mentor_assignments_active_internship": ("has_mentor", "นักศึกษามีพี่เลี้ยงแล้ว"),
    "ix_users_email": ("otp_required", "ยืนยัน OTP ของอีเมลนี้ก่อน"),
    "uq_mentors_user_id_academic_year": ("retry", "มีการตอบรับอีกรายการพร้อมกัน ลองอีกครั้ง"),
}

THAI_MONTHS = ("ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.")
EMAIL_TAKEN = "อีเมลนี้เป็นของบัญชีอื่นในระบบ เชิญเป็นพี่เลี้ยงไม่ได้"


@dataclass
class Issued:
    """A link that has just been made; the token exists only here and in the mail."""

    invitation_id: UUID
    token: str
    token_hash: str
    email: str
    subject: str
    lines: list[str]
    # Goes under the button.
    note: str


@dataclass
class Accepted:
    invitation_id: UUID
    user_id: UUID
    mentor_id: UUID
    email: str
    new_account: bool


def _refuse(code: str, message: str, status_code: int = 409) -> HTTPException:
    return HTTPException(status_code=status_code, detail={"code": code, "message": message})


def _not_saved(db: Session, error: IntegrityError, collisions: dict) -> HTTPException:
    """Only a named collision is the caller's business; anything else is a fault."""
    db.rollback()
    name = getattr(getattr(error.orig, "diag", None), "constraint_name", None)
    if name in collisions:
        return _refuse(*collisions[name])
    logger.error("Mentor invitation not saved (constraint %s)", name, exc_info=error)
    return HTTPException(status_code=500, detail="Unable to save the mentor invitation")


def _aware(moment: datetime) -> datetime:
    # timestamptz comes back aware from Postgres; SQLite (tests) drops the zone.
    return moment if moment.tzinfo is not None else moment.replace(tzinfo=timezone.utc)


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _status(invitation: MentorInvitation) -> str:
    """No job rewrites a status, so a sent link past its date reads as expired."""
    if invitation.status == "sent" and _aware(invitation.expires_at) <= datetime.now(timezone.utc):
        return "expired"
    return invitation.status


def _name(person) -> str:
    return f"{person.first_name} {person.last_name}".strip()


def _placement_query(db: Session):
    return db.query(Internship).options(
        joinedload(Internship.student),
        joinedload(Internship.position).joinedload(Position.company),
    )


def _lock_internship(db: Session, internship_id: UUID) -> Internship:
    db.query(Internship.internship_id).filter(Internship.internship_id == internship_id).with_for_update().first()
    return _placement_query(db).filter(Internship.internship_id == internship_id).populate_existing().one()


def _current_placement(db: Session, student: Student) -> Internship | None:
    return _placement_query(db).filter(
        Internship.student_id == student.id, Internship.status == "placed"
    ).first()


def _active_assignment(db: Session, internship_id: UUID) -> MentorAssignment | None:
    return db.query(MentorAssignment).filter(
        MentorAssignment.internship_id == internship_id, MentorAssignment.status == "active"
    ).first()


def _open_invitation(db: Session, internship_id: UUID) -> MentorInvitation | None:
    return db.query(MentorInvitation).filter(
        MentorInvitation.internship_id == internship_id,
        MentorInvitation.status.in_(OPEN_INVITATION_STATUSES),
    ).first()


def _user_by_email(db: Session, email: str) -> User | None:
    return db.query(User).filter(func.lower(User.email) == email.lower()).first()


def _belongs_to_someone_else(db: Session, email: str) -> bool:
    """True unless the address is free or already a working mentor account (R32)."""
    user = _user_by_email(db, email)
    if user is not None:
        return not user.is_active or ROLE_MENTOR not in roles_for_user(db, user)
    # A student on the roster has no account yet, but the address is theirs.
    return db.query(Student.id).filter(func.lower(Student.email) == email.lower()).first() is not None


# -- students ------------------------------------------------------------


def get_student_mentor(db: Session, current_user: dict) -> StudentMentorResponse:
    student = get_student_for_user(db, current_user)
    internship = _current_placement(db, student)
    if internship is None:
        return StudentMentorResponse(eligible=False)
    response = StudentMentorResponse(eligible=True)
    assignment = _active_assignment(db, internship.internship_id)
    if assignment is not None:
        mentor = assignment.mentor
        response.mentor = StudentMentor(name=_name(mentor), job_title=mentor.job_title, email=mentor.user.email)
    invitation = _open_invitation(db, internship.internship_id)
    if invitation is not None:
        response.invitation = StudentInvitation(
            first_name=invitation.first_name,
            last_name=invitation.last_name,
            job_title=invitation.job_title,
            email=invitation.email,
            status=_status(invitation),
            sent_at=invitation.sent_at,
            expires_at=invitation.expires_at,
        )
    return response


def submit_mentor(db: Session, current_user: dict, data: MentorDetails) -> StudentMentorResponse:
    student = get_student_for_user(db, current_user)
    placement = _current_placement(db, student)
    if placement is None:
        raise _refuse("no_placement", "ต้องยืนยันที่ฝึกก่อนจึงกรอกข้อมูลพี่เลี้ยงได้")
    internship = _lock_internship(db, placement.internship_id)
    if internship.status != "placed":
        db.rollback()
        raise _refuse("no_placement", "ต้องยืนยันที่ฝึกก่อนจึงกรอกข้อมูลพี่เลี้ยงได้")
    if _active_assignment(db, internship.internship_id) is not None:
        db.rollback()
        raise _refuse("has_mentor", "มีพี่เลี้ยงแล้ว หากต้องการเปลี่ยนให้ติดต่อเจ้าหน้าที่ภาควิชา")
    if _open_invitation(db, internship.internship_id) is not None:
        db.rollback()
        raise _refuse("invitation_open", "ส่งข้อมูลพี่เลี้ยงไปแล้ว")
    # A roster row may not be linked to its account yet; the session names the account.
    submitter = student.user_id or _user_by_email(db, current_user["email"]).user_id
    db.add(MentorInvitation(
        invitation_id=uuid4(),
        internship_id=internship.internship_id,
        submitted_by=submitter,
        email=data.email,
        first_name=data.first_name,
        last_name=data.last_name,
        job_title=data.job_title,
    ))
    try:
        db.commit()
    except IntegrityError as error:
        raise _not_saved(db, error, ALREADY_OPEN) from None
    return get_student_mentor(db, current_user)


# -- staff ---------------------------------------------------------------


def _to_row(db: Session, invitation: MentorInvitation, internship: Internship) -> InvitationRow:
    student = internship.student
    company = internship.position.company if internship.position is not None else None
    assignment = db.query(MentorAssignment.assignment_id).filter(
        MentorAssignment.invitation_id == invitation.invitation_id, MentorAssignment.status == "active"
    ).scalar()
    return InvitationRow(
        invitation_id=invitation.invitation_id,
        mentor_name=_name(invitation),
        email=invitation.email,
        job_title=invitation.job_title,
        student_id=student.id,
        student_code=student.student_id,
        student_name=_name(student),
        company_name=company.company_name if company is not None else "",
        status=_status(invitation),
        sent_at=invitation.sent_at,
        expires_at=invitation.expires_at,
        accepted_at=invitation.accepted_at,
        resend_requested_at=invitation.resend_requested_at,
        assignment_id=assignment,
    )


def list_invitations(db: Session) -> list[InvitationRow]:
    """Cancelled ones are history; the audit log keeps who cancelled them."""
    invitations = db.query(MentorInvitation).filter(
        MentorInvitation.status != "cancelled"
    ).order_by(MentorInvitation.created_at.desc()).all()
    placements = {
        row.internship_id: row
        for row in _placement_query(db).filter(
            Internship.internship_id.in_([item.internship_id for item in invitations])
        )
    }
    return [_to_row(db, item, placements[item.internship_id]) for item in invitations]


def read_invitation(db: Session, invitation_id: UUID) -> InvitationRow:
    invitation = db.query(MentorInvitation).filter(MentorInvitation.invitation_id == invitation_id).one()
    internship = _placement_query(db).filter(Internship.internship_id == invitation.internship_id).one()
    return _to_row(db, invitation, internship)


def _lock_open_invitation(db: Session, invitation_id: UUID) -> tuple[MentorInvitation, Internship]:
    internship_id = db.query(MentorInvitation.internship_id).filter(
        MentorInvitation.invitation_id == invitation_id
    ).scalar()
    if internship_id is None:
        raise HTTPException(status_code=404, detail="Invitation not found")
    internship = _lock_internship(db, internship_id)
    invitation = db.query(MentorInvitation).filter(
        MentorInvitation.invitation_id == invitation_id
    ).with_for_update().populate_existing().one()
    if invitation.status not in OPEN_INVITATION_STATUSES:
        db.rollback()
        raise _refuse("wrong_status", "คำเชิญนี้จบแล้ว")
    return invitation, internship


def issue_invitation(db: Session, current_user: dict, invitation_id: UUID) -> Issued:
    """Make a new link (the old one stops working) and the mail that carries it."""
    staff = get_staff_for_user(db, current_user)
    invitation, internship = _lock_open_invitation(db, invitation_id)
    if internship.status != "placed":
        db.rollback()
        raise _refuse("no_placement", "ที่ฝึกนี้ไม่ได้อยู่ในสถานะฝึกแล้ว")
    if _active_assignment(db, internship.internship_id) is not None:
        db.rollback()
        raise _refuse("has_mentor", "นักศึกษามีพี่เลี้ยงแล้ว")
    if _belongs_to_someone_else(db, invitation.email):
        db.rollback()
        raise _refuse("email_taken", EMAIL_TAKEN)

    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    invitation.status = "sent"
    invitation.token_hash = _hash(token)
    invitation.sent_at = now
    invitation.expires_at = now + timedelta(days=settings.MENTOR_INVITATION_DAYS)
    invitation.invited_by = staff.user_id
    invitation.resend_requested_at = None

    student = internship.student
    company = internship.position.company
    last = invitation.expires_at.astimezone(BANGKOK)
    issued = Issued(
        invitation_id=invitation.invitation_id,
        token=token,
        token_hash=invitation.token_hash,
        email=invitation.email,
        subject="เชิญเป็นพี่เลี้ยงสหกิจ",
        lines=[
            f"ภาควิชาเชิญคุณ{invitation.first_name}เป็นพี่เลี้ยงของ {_name(student)} ที่ {company.company_name}",
        ],
        note=(
            f"ลิงก์ใช้ได้ถึง {last.day} {THAI_MONTHS[last.month - 1]} {last.year + 543} "
            f"({settings.MENTOR_INVITATION_DAYS} วัน)"
        ),
    )
    db.commit()
    return issued


def return_to_review(db: Session, invitation_id: UUID, token_hash: str) -> None:
    """The mail did not go out (R36). Leaves a link made since then alone."""
    db.query(MentorInvitation).filter(
        MentorInvitation.invitation_id == invitation_id,
        MentorInvitation.status == "sent",
        MentorInvitation.token_hash == token_hash,
    ).update(
        {"status": "pending_review", "token_hash": None, "sent_at": None, "expires_at": None},
        synchronize_session=False,
    )
    db.commit()


def cancel_invitation(db: Session, invitation_id: UUID) -> InvitationRow:
    invitation, internship = _lock_open_invitation(db, invitation_id)
    invitation.status = "cancelled"
    db.commit()
    return _to_row(db, invitation, internship)


def end_assignment(db: Session, current_user: dict, assignment_id: UUID, reason: str) -> MentorAssignment:
    """Staff end a mentor's care of one student; approved work stays (R12)."""
    staff = get_staff_for_user(db, current_user)
    assignment = db.query(MentorAssignment).filter(
        MentorAssignment.assignment_id == assignment_id
    ).with_for_update().first()
    if assignment is None:
        raise HTTPException(status_code=404, detail="Mentor assignment not found")
    if assignment.status != "active":
        db.rollback()
        raise _refuse("wrong_status", "การดูแลนี้สิ้นสุดแล้ว")
    _end(assignment, staff.staff_id, reason)
    db.commit()
    return assignment


def _end(assignment: MentorAssignment, staff_id: UUID, reason: str) -> None:
    assignment.status = "ended"
    assignment.ended_at = datetime.now(timezone.utc)
    assignment.ended_by_staff_id = staff_id
    assignment.end_reason = reason


def end_mentoring(db: Session, internship_id: UUID, staff_id: UUID, reason: str) -> None:
    """A cancelled placement takes its mentor and any open invitation with it (R36).

    The caller holds the internship lock and commits.
    """
    assignment = _active_assignment(db, internship_id)
    if assignment is not None:
        _end(assignment, staff_id, reason)
    invitation = _open_invitation(db, internship_id)
    if invitation is not None:
        invitation.status = "cancelled"


# -- the emailed link ----------------------------------------------------


def _by_token(db: Session, token: str) -> MentorInvitation | None:
    return db.query(MentorInvitation).filter(MentorInvitation.token_hash == _hash(token)).first()


def _link_state(invitation: MentorInvitation | None) -> str:
    if invitation is None:
        return "invalid"
    current = _status(invitation)
    return {"sent": "open", "expired": "expired", "accepted": "used"}.get(current, "invalid")


def view_invitation(db: Session, token: str) -> InvitationView:
    """Read only: mail scanners open links, so looking never accepts (R5)."""
    invitation = _by_token(db, token)
    state = _link_state(invitation)
    if state != "open":
        return InvitationView(state=state)
    internship = _placement_query(db).filter(Internship.internship_id == invitation.internship_id).one()
    if internship.status != "placed":
        return InvitationView(state="invalid")
    student = internship.student
    advisor = db.query(AdvisorStudentAssignment).filter(
        AdvisorStudentAssignment.student_id == student.id, AdvisorStudentAssignment.status == "active"
    ).first()
    return InvitationView(
        state="open",
        mentor_name=_name(invitation),
        email=invitation.email,
        has_account=_user_by_email(db, invitation.email) is not None,
        student_name=_name(student),
        student_code=student.student_id,
        company_name=internship.position.company.company_name,
        start_date=internship.start_date,
        end_date=internship.end_date,
        advisor_name=_name(advisor.advisor) if advisor is not None else None,
        expires_at=invitation.expires_at,
    )


def request_new_link(db: Session, token: str) -> None:
    """Flag an expired invitation for Staff. Says nothing about any other token."""
    invitation = _by_token(db, token)
    if _link_state(invitation) == "expired" and invitation.resend_requested_at is None:
        invitation.resend_requested_at = datetime.now(timezone.utc)
        db.commit()


def _mentor_row(db: Session, user: User, internship: Internship, invitation: MentorInvitation) -> Mentor:
    """This year's mentor profile, at the company that invited them last (R32)."""
    year_id = internship.student.academic_year_id
    mentor = db.query(Mentor).filter(Mentor.user_id == user.user_id, Mentor.academic_year_id == year_id).first()
    if mentor is None:
        # A returning mentor keeps the name they have, not the one a student typed.
        known = db.query(Mentor).filter(Mentor.user_id == user.user_id).first()
        now = datetime.now(timezone.utc)
        mentor = Mentor(
            mentor_id=uuid4(),
            user_id=user.user_id,
            academic_year_id=year_id,
            first_name=(known or invitation).first_name,
            last_name=(known or invitation).last_name,
            created_at=now,
            updated_at=now,
        )
        db.add(mentor)
    mentor.company_id = internship.position.company_id
    mentor.job_title = mentor.job_title or invitation.job_title
    return mentor


def accept_invitation(db: Session, token: str, signed_in: dict | None) -> Accepted:
    """Link the mentor to the student, creating the account for a new address.

    The token proves who reads that mailbox, which is enough to open a new
    account. An address that already has one must also be signed in (R5).
    """
    found = _by_token(db, token)
    if found is None:
        raise _refuse("invalid", "ลิงก์ใช้ไม่ได้", 404)
    internship = _lock_internship(db, found.internship_id)
    invitation = db.query(MentorInvitation).filter(
        MentorInvitation.invitation_id == found.invitation_id
    ).with_for_update().populate_existing().one()

    def refused(code: str, message: str, status_code: int = 409) -> HTTPException:
        db.rollback()
        return _refuse(code, message, status_code)

    state = _link_state(invitation) if invitation.token_hash == _hash(token) else "invalid"
    if state == "used":
        raise refused("used", "ตอบรับไปแล้ว ลิงก์นี้ใช้ซ้ำไม่ได้")
    if state == "expired":
        raise refused("expired", "ลิงก์หมดอายุ")
    if state != "open" or internship.status != "placed":
        raise refused("invalid", "ลิงก์ใช้ไม่ได้", 404)
    if _active_assignment(db, internship.internship_id) is not None:
        raise refused("has_mentor", "นักศึกษามีพี่เลี้ยงแล้ว")
    if _belongs_to_someone_else(db, invitation.email):
        raise refused("email_taken", EMAIL_TAKEN)

    user = _user_by_email(db, invitation.email)
    new_account = user is None
    if not new_account and not (
        signed_in
        and str(signed_in.get("email", "")).lower() == invitation.email
        and normalize_role(signed_in.get("role")) == ROLE_MENTOR
    ):
        # 409, not 401: the frontend reads a 401 as "your session expired".
        raise refused("otp_required", "ยืนยัน OTP ของอีเมลนี้ก่อน")

    try:
        if new_account:
            user = User(
                user_id=uuid4(), email=invitation.email, role=ROLE_MENTOR, is_active=True, status="active"
            )
            db.add(user)
            db.flush()  # the role row points at it
            db.add(UserRole(user_id=user.user_id, role=ROLE_MENTOR))
        mentor = _mentor_row(db, user, internship, invitation)
        db.flush()  # the assignment points at the mentor
        db.add(MentorAssignment(
            assignment_id=uuid4(),
            internship_id=internship.internship_id,
            mentor_id=mentor.mentor_id,
            invitation_id=invitation.invitation_id,
        ))
        invitation.status = "accepted"
        invitation.accepted_at = datetime.now(timezone.utc)
        accepted = Accepted(invitation.invitation_id, user.user_id, mentor.mentor_id, invitation.email, new_account)
        db.commit()
    except IntegrityError as error:
        raise _not_saved(db, error, ACCEPT_COLLISIONS) from None
    return accepted
