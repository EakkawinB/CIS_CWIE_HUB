"""R3: what a student may do before department staff approve the registration.

Enforced on the server for every signed-in route; hiding screens is not enough.
"""

from fastapi import HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.academic_year import order_by_current_academic_year
from app.models.student import Student
from app.models.user import User

PENDING_DETAIL = {
    "code": "registration_pending",
    "message": "คำขอลงทะเบียนของคุณอยู่ระหว่างรออนุมัติ",
}
NOT_APPROVED_DETAIL = {
    "code": "not_approved",
    "message": "ใช้ได้เมื่อเจ้าหน้าที่ภาควิชาอนุมัติการลงทะเบียนแล้ว",
}

# Everything a student who is not approved may still call (route templates).
# Notifications join this list when that module is built.
OPEN_ROUTES = frozenset(
    {"/auth/me", "/auth/logout", "/auth/switch-role", "/me/registration", "/me/profile"}
)


def student_eligibility(db: Session, email: str) -> str | None:
    """The status on the account's roster row, this round's first, else its newest one.

    An earlier round keeps its access after a new round becomes current (R21).
    None when the account is on no roster.
    """
    address = str(email or "").strip().lower()
    if not address:
        return None
    user = db.query(User).filter(func.lower(User.email) == address).first()
    conditions = [func.lower(Student.email) == address]
    if user is not None:
        conditions.append(Student.user_id == user.user_id)
    row = order_by_current_academic_year(db.query(Student).filter(or_(*conditions)), Student).first()
    return None if row is None else row.eligibility_status


def refuse_if_waiting(db: Session, email: str, role: str) -> None:
    """R23 item 23: a student whose request is waiting does not get a session."""
    if role == "student" and student_eligibility(db, email) == "pending":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=PENDING_DETAIL)
