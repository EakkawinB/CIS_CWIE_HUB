"""Admin queries and mutations for Batch B3."""

import csv
import io
import json
from datetime import datetime
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.rbac import ALL_ROLES, normalize_role, permissions_for_role
from app.models.audit_log import AuditLog
from app.models.company import Company
from app.models.mentor import Mentor
from app.models.user import User
from app.schemas.admin import (
    AdminMentorResponse,
    AdminUserListResponse,
    AdminUserResponse,
    AuditLogListResponse,
    AuditLogResponse,
    RbacMatrixResponse,
    RbacRoleResponse,
)
from app.services import session_service
from app.services.role_service import holds_role
from app.services.otp_service import clear_lockout, revoke_otp


def list_users(
    db: Session,
    search: str | None,
    role: str | None,
    status_filter: str | None,
    page: int,
    page_size: int,
) -> AdminUserListResponse:
    query = db.query(User)
    if search:
        needle = f"%{search.strip().lower()}%"
        query = query.filter(func.lower(User.email).like(needle))
    if role:
        query = query.filter(holds_role(role))
    if status_filter:
        query = query.filter(User.status == status_filter)

    total = query.count()
    rows = (
        query.order_by(User.email)
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return AdminUserListResponse(
        items=[
            AdminUserResponse(
                user_id=row.user_id,
                email=row.email,
                user_role=row.role,
                status=row.status,
                is_active=row.is_active,
                created_at=row.created_at,
            )
            for row in rows
        ],
        page=page,
        page_size=page_size,
        total=total,
    )


def get_user(db: Session, user_id: UUID) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    return user


def set_user_active(db: Session, user_id: UUID, active: bool) -> User:
    user = get_user(db, user_id)
    user.is_active = active
    user.status = "active" if active else "suspended"
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to update user status",
        ) from None
    db.refresh(user)
    return user


async def reset_user_otp(db: Session, user_id: UUID) -> User:
    user = get_user(db, user_id)
    role = normalize_role(user.role) or user.role
    await revoke_otp(user.email, role)
    await clear_lockout(user.email)
    return user


async def force_logout_user(db: Session, user_id: UUID) -> tuple[User, int]:
    """Revoke every live session of one user (R12 Admin security operations)."""
    user = get_user(db, user_id)
    revoked = await session_service.revoke_user_sessions(db, user.user_id)
    return user, revoked


def _audit_query(
    db: Session,
    actor_user_id: UUID | None,
    action_code: str | None,
    target_type: str | None,
    target_id: str | None,
    status_filter: str | None,
    from_date: datetime | None,
    to_date: datetime | None,
):
    query = db.query(AuditLog)
    if actor_user_id is not None:
        query = query.filter(AuditLog.actor_user_id == actor_user_id)
    if action_code:
        query = query.filter(AuditLog.action_code == action_code)
    if target_type:
        query = query.filter(AuditLog.target_type == target_type)
    if target_id:
        query = query.filter(AuditLog.target_id == target_id)
    if status_filter:
        query = query.filter(AuditLog.status == status_filter)
    if from_date is not None:
        query = query.filter(AuditLog.created_at >= from_date)
    if to_date is not None:
        query = query.filter(AuditLog.created_at <= to_date)
    return query.order_by(AuditLog.created_at.desc())


def list_audit_logs(
    db: Session,
    actor_user_id: UUID | None,
    action_code: str | None,
    target_type: str | None,
    target_id: str | None,
    status_filter: str | None,
    from_date: datetime | None,
    to_date: datetime | None,
    page: int,
    page_size: int,
) -> AuditLogListResponse:
    query = _audit_query(
        db,
        actor_user_id,
        action_code,
        target_type,
        target_id,
        status_filter,
        from_date,
        to_date,
    )
    total = query.count()
    rows = query.offset((page - 1) * page_size).limit(page_size).all()
    return AuditLogListResponse(
        items=[AuditLogResponse.model_validate(row) for row in rows],
        page=page,
        page_size=page_size,
        total=total,
    )


def audit_logs_csv(
    db: Session,
    actor_user_id: UUID | None,
    action_code: str | None,
    target_type: str | None,
    target_id: str | None,
    status_filter: str | None,
    from_date: datetime | None,
    to_date: datetime | None,
) -> str:
    rows = _audit_query(
        db,
        actor_user_id,
        action_code,
        target_type,
        target_id,
        status_filter,
        from_date,
        to_date,
    ).all()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "created_at",
            "actor_user_id",
            "actor_role",
            "action_code",
            "target_type",
            "target_id",
            "ip",
            "status",
            "details",
        ]
    )
    for row in rows:
        writer.writerow(
            [
                row.created_at.isoformat() if row.created_at else "",
                str(row.actor_user_id) if row.actor_user_id else "",
                row.actor_role or "",
                row.action_code,
                row.target_type or "",
                row.target_id or "",
                row.ip or "",
                row.status,
                (
                    json.dumps(
                        row.details,
                        ensure_ascii=False,
                        default=str,
                    )
                    if row.details is not None
                    else ""
                ),
            ]
        )
    return "\ufeff" + output.getvalue()


def rbac_matrix() -> RbacMatrixResponse:
    return RbacMatrixResponse(
        roles=[
            RbacRoleResponse(
                role_name=role,
                permissions=sorted(permissions_for_role(role)),
            )
            for role in ALL_ROLES
        ]
    )


def assign_mentor_company(
    db: Session,
    mentor_id: UUID,
    company_id: UUID,
) -> AdminMentorResponse:
    mentor = db.get(Mentor, mentor_id)
    if mentor is None:
        raise HTTPException(status_code=404, detail="Mentor not found")
    company = db.get(Company, company_id)
    if company is None:
        raise HTTPException(status_code=404, detail="Company not found")
    mentor.company_id = company.company_id
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to assign mentor company",
        ) from None
    db.refresh(mentor)
    return AdminMentorResponse(
        mentor_id=mentor.mentor_id,
        company_id=mentor.company_id,
        company_name=company.company_name,
    )
