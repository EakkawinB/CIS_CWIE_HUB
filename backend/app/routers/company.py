import logging
from pathlib import Path
from uuid import UUID, uuid4
from typing import Literal
from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_

from app.models.position import Position
from app.database import get_db
from app.core.dependencies import require_role
from app.core.identity import get_student_for_user
from app.core.rbac import normalize_role
from app.models.company import Company
from app.schemas.company import (
    CompanyResponse,
    CompanyCreate,
    CompanyUpdate,
    CompanyBrowseResponse,
)
from app.schemas.position import PositionResponse
from app.services.audit_service import record_audit
from app.services.public_service import position_open_to, visible_company
from app.services.storage_service import upload_logo


logger = logging.getLogger(__name__)

# R30: PNG or JPG up to 2 MB. Name, declared type and first bytes must agree.
LOGO_MAX_BYTES = 2 * 1024 * 1024
LOGO_TYPES = {
    "image/png": ((".png",), b"\x89PNG\r\n\x1a\n"),
    "image/jpeg": ((".jpg", ".jpeg"), b"\xff\xd8\xff"),
}


router = APIRouter(
    prefix="/companies",
    tags=["Companies"]
)


def _companies_for(db: Session, current_user: dict):
    """A student sees only companies in business; other roles are unfiltered.

    A company known only through another student's proposal stays hidden too (R12).
    """
    query = db.query(Company)
    if normalize_role(current_user.get("role")) == "student":
        student = get_student_for_user(db, current_user)
        query = query.filter(
            *visible_company(),
            or_(~Company.positions.any(), Company.positions.any(position_open_to(student.id))),
        )
    return query


def _check_status_reason(company: Company) -> None:
    """A company that is paused or blocked says why; an active one has no reason (R30)."""
    if company.status in (None, "active"):
        company.status_reason = None
        return
    company.status_reason = (company.status_reason or "").strip()
    if not company.status_reason:
        raise HTTPException(status_code=422, detail="A reason is required to pause or block a company")


def _audit_status(db, current_user, request, company: Company, old: str) -> None:
    if company.status != old:
        record_audit(
            db, current_user, request, "company.status", "company", company.company_id,
            details={"old": old, "new": company.status, "reason": company.status_reason},
        )


# =========================================================
# GET ALL COMPANIES
# ทุก role ที่ login สามารถดูได้
# =========================================================
@router.get(
    "",
    response_model=list[CompanyResponse]
)
def get_companies(
    db: Session = Depends(get_db),
    current_user: dict = Depends(
        require_role("student", "staff")
    ),
):
    return _companies_for(db, current_user).all()


# =========================================================
# CREATE COMPANY
# Staff only
# =========================================================
@router.post(
    "",
    response_model=CompanyResponse
)
def create_company(
    request: Request,
    company_data: CompanyCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    company = Company(
        company_id=uuid4(),
        **company_data.model_dump()
    )

    _check_status_reason(company)
    db.add(company)
    db.commit()
    db.refresh(company)
    _audit_status(db, current_user, request, company, "active")

    return company

# =========================================================
# BROWSE COMPANIES
# Student only
# =========================================================
@router.get(
    "/browse",
    response_model=list[CompanyBrowseResponse]
)
def browse_companies(
    search: str | None = Query(default=None),
    province: str | None = Query(default=None),
    position_status: Literal["open", "closed"] | None = Query(default=None),

    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("student")),
):
    student = get_student_for_user(db, current_user)
    query = _companies_for(db, current_user)

    # ค้นหาจากชื่อบริษัทหรือตำแหน่งงาน
    if search:

        query = (
            query
            .outerjoin(
                Position,
                and_(Position.company_id == Company.company_id, position_open_to(student.id)),
            )
            .filter(
                or_(
                    Company.company_name.ilike(f"%{search}%"),
                    Position.position_name.ilike(f"%{search}%"),
                )
            )
            .distinct()
        )
   
    # กรองจังหวัด
    if province:
        query = query.filter(
            Company.province.ilike(f"%{province}%")
        )

    result = []
    for company in query.all():
        positions = [
            PositionResponse.model_validate(position)
            for position in company.positions
            if position.proposed_by_student_id in (None, student.id)
            and (position_status is None or position.status == position_status)
        ]
        # A status filter drops companies with nothing left to show.
        if positions or position_status is None:
            result.append(
                CompanyBrowseResponse.model_validate(company).model_copy(update={"positions": positions})
            )
    return result


# =========================================================
# GET COMPANY BY ID
# ทุก role ที่ login สามารถดูได้
# =========================================================
@router.get(
    "/{company_id}",
    response_model=CompanyResponse
)
def get_company(
    company_id: UUID,
    db: Session = Depends(get_db),
    current_user: dict = Depends(
        require_role("student", "staff")
    ),
):
    company = (
        _companies_for(db, current_user)
        .filter(Company.company_id == company_id)
        .first()
    )

    if company is None:
        raise HTTPException(
            status_code=404,
            detail="Company not found"
        )

    return company


# =========================================================
# UPDATE COMPANY
# Staff only
# =========================================================
@router.put(
    "/{company_id}",
    response_model=CompanyResponse
)
def update_company(
    request: Request,
    company_id: UUID,
    company_data: CompanyUpdate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    company = (
        db.query(Company)
        .filter(Company.company_id == company_id)
        .first()
    )

    if company is None:
        raise HTTPException(
            status_code=404,
            detail="Company not found"
        )

    update_data = company_data.model_dump(exclude_unset=True)
    old_status = company.status
    was_removed = company.is_active is False

    for field, value in update_data.items():
        setattr(company, field, value)

    if {"status", "status_reason"} & update_data.keys():
        _check_status_reason(company)

    db.commit()
    db.refresh(company)
    _audit_status(db, current_user, request, company, old_status)
    # Its positions stay closed: staff open the ones that are still offered.
    if was_removed and company.is_active:
        record_audit(db, current_user, request, "company.restore", "company", company.company_id)

    return company


# =========================================================
# UPLOAD LOGO
# Staff only; the only way a logo address is set
# =========================================================
@router.post(
    "/{company_id}/logo",
    response_model=CompanyResponse
)
def upload_company_logo(
    company_id: UUID,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    company = db.query(Company).filter(Company.company_id == company_id).first()
    if company is None:
        raise HTTPException(status_code=404, detail="Company not found")

    content = file.file.read(LOGO_MAX_BYTES + 1)
    extensions, magic = LOGO_TYPES.get(file.content_type, ((), b""))
    if (
        Path(file.filename or "").suffix.lower() not in extensions
        or not content.startswith(magic)
        or len(content) > LOGO_MAX_BYTES
    ):
        raise HTTPException(status_code=422, detail="The logo must be a PNG or JPG file of 2 MB or less")

    try:
        url = upload_logo(str(company_id), content, file.content_type)
    except Exception as error:
        logger.error("Logo upload failed: %s", type(error).__name__)
        raise HTTPException(status_code=502, detail="Unable to store the logo") from None

    # The address stays the same between uploads; the query keeps caches off the old one.
    company.logo_url = f"{url}?v={uuid4().hex[:8]}"
    db.commit()
    db.refresh(company)
    return company


# =========================================================
# DELETE COMPANY
# Staff only
# =========================================================
@router.delete(
    "/{company_id}"
)
def delete_company(
    company_id: UUID,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role("staff")),
):
    company = (
        db.query(Company)
        .filter(Company.company_id == company_id)
        .first()
    )

    if company is None:
        raise HTTPException(
            status_code=404,
            detail="Company not found"
        )

    # Soft delete: keep the row so positions, applications and internships
    # that reference it stay valid. Its positions are closed so nobody can
    # apply to them.
    company.is_active = False
    db.query(Position).filter(
        Position.company_id == company_id
    ).update({Position.status: "closed"}, synchronize_session=False)
    db.commit()

    return {
        "message": "Company deleted successfully"
    }