from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import Response
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.dependencies import require_permission
from app.core.rbac import (
    PERM_ADMIN_REPORTS_READ,
    PERM_ADMIN_ROLES_MANAGE,
    PERM_ADMIN_USERS_MANAGE,
)
from app.core.redis import RedisUnavailableError
from app.database import get_db
from app.models.user import User
from app.schemas.admin import (
    AdminForceLogoutResponse,
    AdminMentorResponse,
    AdminResetOtpResponse,
    AdminRoleChangeRequest,
    AdminUserListResponse,
    AdminUserResponse,
    AdminUserRolesResponse,
    AuditLogListResponse,
    MentorCompanyUpdate,
    RbacMatrixResponse,
)
from app.services import admin_service, role_service
from app.services.audit_service import record_audit


router = APIRouter(
    prefix="/admin",
    tags=["Admin"],
)


@router.get(
    "/users",
    response_model=AdminUserListResponse,
)
def get_users(
    search: str | None = Query(default=None, max_length=255),
    role: str | None = Query(default=None, max_length=50),
    status_filter: Literal["active", "pending", "suspended"] | None = Query(
        default=None, alias="status"
    ),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
    current_user=Depends(require_permission(PERM_ADMIN_USERS_MANAGE)),
    db: Session = Depends(get_db),
):
    return admin_service.list_users(
        db, search, role, status_filter, page, page_size
    )


@router.patch(
    "/users/{user_id}/suspend",
    response_model=AdminUserResponse,
)
def suspend_user(
    user_id: UUID,
    request: Request,
    current_user=Depends(require_permission(PERM_ADMIN_USERS_MANAGE)),
    db: Session = Depends(get_db),
):
    if str(current_user.get("sub")) == str(user_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot suspend your own account",
        )
    user = admin_service.set_user_active(db, user_id, False)
    record_audit(
        db,
        current_user,
        request,
        "admin.user.suspend",
        target_type="user",
        target_id=user.user_id,
        details={"status": user.status, "role": user.role},
    )
    return user


@router.patch(
    "/users/{user_id}/activate",
    response_model=AdminUserResponse,
)
def activate_user(
    user_id: UUID,
    request: Request,
    current_user=Depends(require_permission(PERM_ADMIN_USERS_MANAGE)),
    db: Session = Depends(get_db),
):
    user = admin_service.set_user_active(db, user_id, True)
    record_audit(
        db,
        current_user,
        request,
        "admin.user.activate",
        target_type="user",
        target_id=user.user_id,
        details={"status": user.status, "role": user.role},
    )
    return user


@router.post(
    "/users/{user_id}/reset-otp",
    response_model=AdminResetOtpResponse,
)
async def reset_user_otp(
    user_id: UUID,
    request: Request,
    current_user=Depends(require_permission(PERM_ADMIN_USERS_MANAGE)),
    db: Session = Depends(get_db),
):
    try:
        user = await admin_service.reset_user_otp(db, user_id)
    except RedisUnavailableError:
        record_audit(
            db,
            current_user,
            request,
            "admin.user.reset_otp",
            target_type="user",
            target_id=user_id,
            status="failure",
            details={"reason": "redis_unavailable"},
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "ระบบยืนยันตัวตนไม่พร้อมใช้งานชั่วคราว "
                "กรุณาลองใหม่ภายหลัง"
            ),
        ) from None

    record_audit(
        db,
        current_user,
        request,
        "admin.user.reset_otp",
        target_type="user",
        target_id=user.user_id,
        details={"role": user.role},
    )
    return AdminResetOtpResponse(
        success=True,
        message="ยกเลิก OTP ของผู้ใช้แล้ว",
        user_id=user.user_id,
        email=user.email,
    )


@router.post(
    "/users/{user_id}/force-logout",
    response_model=AdminForceLogoutResponse,
)
async def force_logout_user(
    user_id: UUID,
    request: Request,
    current_user=Depends(require_permission(PERM_ADMIN_USERS_MANAGE)),
    db: Session = Depends(get_db),
):
    """End every live session of one user, on every device."""
    try:
        user, revoked = await admin_service.force_logout_user(db, user_id)
    except HTTPException as error:
        if error.status_code == status.HTTP_503_SERVICE_UNAVAILABLE:
            record_audit(
                db,
                current_user,
                request,
                "admin.user.force_logout",
                target_type="user",
                target_id=user_id,
                status="failure",
                details={"reason": "redis_unavailable"},
            )
        raise

    record_audit(
        db,
        current_user,
        request,
        "admin.user.force_logout",
        target_type="user",
        target_id=user.user_id,
        details={"revoked": revoked, "role": user.role},
    )
    return AdminForceLogoutResponse(
        message="ออกจากระบบทุกอุปกรณ์ของผู้ใช้แล้ว",
        user_id=user.user_id,
        email=user.email,
        revoked=revoked,
    )


def _roles_response(user, roles, message):
    return AdminUserRolesResponse(
        message=message,
        user_id=user.user_id,
        email=user.email,
        roles=roles,
        primary_role=user.role,
    )


@router.post(
    "/users/{user_id}/roles",
    response_model=AdminUserRolesResponse,
)
def add_user_role(
    user_id: UUID,
    data: AdminRoleChangeRequest,
    request: Request,
    current_user=Depends(require_permission(PERM_ADMIN_ROLES_MANAGE)),
    db: Session = Depends(get_db),
):
    """Give an account one more role (advisor / staff / admin combine)."""
    user, roles = role_service.add_role(db, user_id, data.role)
    record_audit(
        db,
        current_user,
        request,
        "admin.user.role_add",
        target_type="user",
        target_id=user.user_id,
        details={"role": data.role, "roles": roles},
    )
    return _roles_response(user, roles, "เพิ่ม role ให้ผู้ใช้แล้ว")


@router.delete(
    "/users/{user_id}/roles/{role}",
    response_model=AdminUserRolesResponse,
)
def remove_user_role(
    user_id: UUID,
    role: Literal["student", "advisor", "mentor", "staff", "admin"],
    request: Request,
    current_user=Depends(require_permission(PERM_ADMIN_ROLES_MANAGE)),
    db: Session = Depends(get_db),
):
    """Take a role away. Live sessions in that role stop working at once."""
    acting = (
        db.query(User)
        .filter(func.lower(User.email) == str(current_user.get("email") or "").lower())
        .first()
    )
    user, roles = role_service.remove_role(
        db, user_id, role, acting.user_id if acting else None
    )
    record_audit(
        db,
        current_user,
        request,
        "admin.user.role_remove",
        target_type="user",
        target_id=user.user_id,
        details={"role": role, "roles": roles},
    )
    return _roles_response(user, roles, "ถอน role ของผู้ใช้แล้ว")


@router.get(
    "/audit-logs",
    response_model=AuditLogListResponse,
)
def get_audit_logs(
    actor_user_id: UUID | None = Query(default=None),
    action_code: str | None = Query(default=None, max_length=80),
    target_type: str | None = Query(default=None, max_length=50),
    target_id: str | None = Query(default=None, max_length=100),
    status_filter: Literal["success", "failure"] | None = Query(
        default=None, alias="status"
    ),
    from_date: datetime | None = Query(default=None),
    to_date: datetime | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    current_user=Depends(require_permission(PERM_ADMIN_REPORTS_READ)),
    db: Session = Depends(get_db),
):
    return admin_service.list_audit_logs(
        db,
        actor_user_id,
        action_code,
        target_type,
        target_id,
        status_filter,
        from_date,
        to_date,
        page,
        page_size,
    )


@router.get("/audit-logs/export")
def export_audit_logs(
    actor_user_id: UUID | None = Query(default=None),
    action_code: str | None = Query(default=None, max_length=80),
    target_type: str | None = Query(default=None, max_length=50),
    target_id: str | None = Query(default=None, max_length=100),
    status_filter: Literal["success", "failure"] | None = Query(
        default=None, alias="status"
    ),
    from_date: datetime | None = Query(default=None),
    to_date: datetime | None = Query(default=None),
    current_user=Depends(require_permission(PERM_ADMIN_REPORTS_READ)),
    db: Session = Depends(get_db),
):
    csv_text = admin_service.audit_logs_csv(
        db,
        actor_user_id,
        action_code,
        target_type,
        target_id,
        status_filter,
        from_date,
        to_date,
    )
    return Response(
        content=csv_text.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="audit_logs.csv"'
        },
    )


@router.get(
    "/rbac-matrix",
    response_model=RbacMatrixResponse,
)
def get_rbac_matrix(
    current_user=Depends(require_permission(PERM_ADMIN_ROLES_MANAGE)),
):
    return admin_service.rbac_matrix()


@router.patch(
    "/mentors/{mentor_id}/company",
    response_model=AdminMentorResponse,
)
def assign_mentor_company(
    mentor_id: UUID,
    data: MentorCompanyUpdate,
    request: Request,
    current_user=Depends(require_permission(PERM_ADMIN_USERS_MANAGE)),
    db: Session = Depends(get_db),
):
    result = admin_service.assign_mentor_company(
        db, mentor_id, data.company_id
    )
    record_audit(
        db,
        current_user,
        request,
        "admin.mentor.company",
        target_type="mentor",
        target_id=mentor_id,
        details={"company_id": str(data.company_id)},
    )
    return result
