"""The optional phone number on ``users.phone`` and who may see it
(CLAUDE.md R22 point 12, R23 point 5).

Visible to: the owner; every ``staff``-role account (R22 note: there is no
per-student staff link in the schema); the advisor assigned to that student.
The mentor of the student is added with ``mentor_assignments`` (module 4);
until then no mentor sees it. Admin is not staff, so admin does not see it.
The viewer's **active** role decides, not every role the account holds.
"""

import re
from typing import Optional

from sqlalchemy.orm import Session

from app.core.rbac import ROLE_ADVISOR, ROLE_MENTOR, ROLE_STAFF, normalize_role
from app.models.advisor import Advisor
from app.models.advisor_assignment import AdvisorStudentAssignment
from app.models.internship import Internship
from app.models.mentor import Mentor
from app.models.mentor_assignment import MentorAssignment
from app.models.student import Student
from app.models.user import User

# Digits with the usual separators; a single leading + is allowed.
_ALLOWED = re.compile(r"^\+?[0-9 ()-]+$")
MIN_DIGITS = 8
MAX_DIGITS = 15  # E.164 upper bound


def normalize_phone(value: Optional[str]) -> Optional[str]:
    """Trim; empty means "no number"; anything odd raises ``ValueError``."""
    if value is None:
        return None
    text = value.strip()
    if not text:
        return None
    if len(text) > 50 or not _ALLOWED.match(text):
        raise ValueError("Enter a phone number using digits, spaces, + ( ) and -")
    digits = sum(character.isdigit() for character in text)
    if not MIN_DIGITS <= digits <= MAX_DIGITS:
        raise ValueError(f"A phone number has {MIN_DIGITS} to {MAX_DIGITS} digits")
    return text


def can_view_phone(
    db: Session, viewer: User, active_role: Optional[str], target: User
) -> bool:
    if viewer.user_id == target.user_id:
        return True
    role = normalize_role(active_role)
    if role == ROLE_STAFF:
        return True
    if role == ROLE_MENTOR:
        return (
            db.query(MentorAssignment)
            .join(Mentor, Mentor.mentor_id == MentorAssignment.mentor_id)
            .join(Internship, Internship.internship_id == MentorAssignment.internship_id)
            .join(Student, Student.id == Internship.student_id)
            .filter(
                Mentor.user_id == viewer.user_id,
                MentorAssignment.status == "active",
                Student.user_id == target.user_id,
            )
            .first()
            is not None
        )
    if role == ROLE_ADVISOR:
        advisor = (
            db.query(Advisor).filter(Advisor.user_id == viewer.user_id).first()
        )
        if advisor is None:
            return False
        return (
            db.query(AdvisorStudentAssignment)
            .join(Student, Student.id == AdvisorStudentAssignment.student_id)
            .filter(
                AdvisorStudentAssignment.advisor_id == advisor.advisor_id,
                AdvisorStudentAssignment.status == "active",
                Student.user_id == target.user_id,
            )
            .first()
            is not None
        )
    return False
