from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class AdminUserResponse(BaseModel):
    user_id: UUID
    email: str
    user_role: str = Field(validation_alias="role")
    status: str
    is_active: bool
    created_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True, populate_by_name=True)


class AdminUserListResponse(BaseModel):
    items: list[AdminUserResponse]
    page: int
    page_size: int
    total: int


class AdminResetOtpResponse(BaseModel):
    success: bool = True
    message: str
    user_id: UUID
    email: str


class AdminRoleChangeRequest(BaseModel):
    role: Literal["student", "advisor", "mentor", "staff", "admin"]


class AdminUserRolesResponse(BaseModel):
    success: bool = True
    message: str
    user_id: UUID
    email: str
    roles: list[str]
    primary_role: str


class AdminForceLogoutResponse(BaseModel):
    success: bool = True
    message: str
    user_id: UUID
    email: str
    revoked: int


class AuditLogResponse(BaseModel):
    audit_id: UUID
    actor_user_id: UUID | None = None
    actor_role: str | None = None
    action_code: str
    target_type: str | None = None
    target_id: str | None = None
    ip: str | None = None
    status: str
    details: dict[str, Any] | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AuditLogListResponse(BaseModel):
    items: list[AuditLogResponse]
    page: int
    page_size: int
    total: int


class RbacRoleResponse(BaseModel):
    role_name: str
    permissions: list[str]


class RbacMatrixResponse(BaseModel):
    roles: list[RbacRoleResponse]


class MentorCompanyUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    company_id: UUID


class AdminMentorResponse(BaseModel):
    mentor_id: UUID
    company_id: UUID | None = None
    company_name: str | None = None
