"""Roles per account (module 2c; CLAUDE.md R6, R12, R19, R23).

``user_roles`` is the source of truth. ``users.role`` stays during the expand
phase as the person's primary role; accounts that have no ``user_roles`` row
yet fall back to it.

Rule (R12): advisor, staff and admin may be combined; a student or a mentor
holds exactly one role. The database enforces it with a deferred trigger;
:func:`validate_role_set` checks first so the caller gets a clear message.
"""

from typing import Iterable
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy import and_, exists, or_
from sqlalchemy.orm import Session

from app.core.rbac import (
    ALL_ROLES,
    ROLE_ADMIN,
    ROLE_MENTOR,
    ROLE_STUDENT,
    normalize_role,
)
from app.models.user import User
from app.models.user_role import UserRole

STANDALONE_ROLES = frozenset({ROLE_STUDENT, ROLE_MENTOR})


def sort_roles(roles: Iterable[str]) -> list[str]:
    """Catalogue order (student, advisor, mentor, staff, admin), no repeats."""
    held = set(roles)
    return [role for role in ALL_ROLES if role in held]


def validate_role_set(roles: Iterable[str]) -> None:
    held = set(roles)
    if not held:
        raise ValueError("an account needs at least one role")
    unknown = held - set(ALL_ROLES)
    if unknown:
        raise ValueError(f"unknown role: {', '.join(sorted(unknown))}")
    if len(held) > 1 and held & STANDALONE_ROLES:
        raise ValueError("a student or mentor account can hold only one role")


def holds_role(role: str):
    """SQL condition on ``User``: the account holds this role (R12).

    ``users.role`` only counts for an account that has no ``user_roles`` row.
    """
    own = exists().where(UserRole.user_id == User.user_id)
    return or_(own.where(UserRole.role == role), and_(~own, User.role == role))


def roles_for_user(db: Session, user: User) -> list[str]:
    rows = (
        db.query(UserRole.role).filter(UserRole.user_id == user.user_id).all()
    )
    roles = sort_roles(row[0] for row in rows)
    if roles:
        return roles
    primary = normalize_role(user.role)
    return [primary] if primary else []


def _get_user(db: Session, user_id: UUID) -> User:
    user = (
        db.query(User).filter(User.user_id == user_id).with_for_update().first()
    )
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    return user


def _conflict(message: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=message)


def add_role(db: Session, user_id: UUID, role: str) -> tuple[User, list[str]]:
    user = _get_user(db, user_id)
    roles = roles_for_user(db, user)
    if role in roles:
        raise _conflict("The account already holds this role")
    try:
        validate_role_set([*roles, role])
    except ValueError as error:
        raise _conflict(str(error)) from None
    try:
        # An account that predates user_roles gets its primary row first, so
        # the set in the table is complete.
        has_rows = (
            db.query(UserRole).filter(UserRole.user_id == user.user_id).first()
            is not None
        )
        if not has_rows:
            for existing in roles:
                db.add(UserRole(user_id=user.user_id, role=existing))
        db.add(UserRole(user_id=user.user_id, role=role))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _conflict("This role change is not allowed") from None
    return user, roles_for_user(db, user)


def remove_role(
    db: Session, user_id: UUID, role: str, acting_user_id: UUID | None
) -> tuple[User, list[str]]:
    user = _get_user(db, user_id)
    roles = roles_for_user(db, user)
    if role not in roles:
        raise HTTPException(status_code=404, detail="The account does not hold this role")
    if len(roles) == 1:
        raise _conflict("An account must keep at least one role")
    if role == ROLE_ADMIN and acting_user_id == user.user_id:
        raise _conflict("You cannot remove your own admin role")

    remaining = [r for r in roles if r != role]
    has_rows = (
        db.query(UserRole).filter(UserRole.user_id == user.user_id).first()
        is not None
    )
    if not has_rows:
        for existing in remaining:
            db.add(UserRole(user_id=user.user_id, role=existing))
    else:
        db.query(UserRole).filter(
            UserRole.user_id == user.user_id, UserRole.role == role
        ).delete()
    if normalize_role(user.role) == role:
        user.role = remaining[0]
    db.commit()
    return user, roles_for_user(db, user)
