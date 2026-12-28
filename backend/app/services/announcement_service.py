"""Admin announcements CRUD plus the student dashboard feed (Batch B5)."""

from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import case, func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.announcement import Announcement
from app.models.user import User
from app.schemas.announcement import (
    AnnouncementCreate,
    AnnouncementListResponse,
    AnnouncementResponse,
    AnnouncementUpdate,
)


def _actor_id(db: Session, current_user: dict | None) -> UUID | None:
    email = (current_user or {}).get("email")
    if not email:
        return None
    user = (
        db.query(User)
        .filter(func.lower(User.email) == str(email).lower())
        .first()
    )
    return user.user_id if user is not None else None


def _get(db: Session, announcement_id: UUID) -> Announcement:
    row = db.get(Announcement, announcement_id)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Announcement not found",
        )
    return row


def _response(row: Announcement) -> AnnouncementResponse:
    return AnnouncementResponse.model_validate(row)


def list_admin(
    db: Session,
    target: str | None,
    priority: str | None,
    is_active: bool | None,
    search: str | None,
    page: int,
    page_size: int,
) -> AnnouncementListResponse:
    query = db.query(Announcement)
    if target:
        query = query.filter(Announcement.target == target)
    if priority:
        query = query.filter(Announcement.priority == priority)
    if is_active is not None:
        query = query.filter(Announcement.is_active.is_(is_active))
    if search:
        needle = f"%{search.strip().lower()}%"
        query = query.filter(
            or_(
                func.lower(Announcement.title_th).like(needle),
                func.lower(Announcement.title_en).like(needle),
                func.lower(Announcement.body_th).like(needle),
                func.lower(Announcement.body_en).like(needle),
            )
        )

    total = query.count()
    rows = (
        query.order_by(
            Announcement.created_at.desc(),
            Announcement.announcement_id.desc(),
        )
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return AnnouncementListResponse(
        items=[_response(row) for row in rows],
        page=page,
        page_size=page_size,
        total=total,
    )


def get_one(db: Session, announcement_id: UUID) -> AnnouncementResponse:
    return _response(_get(db, announcement_id))


def create(
    db: Session,
    current_user: dict | None,
    data: AnnouncementCreate,
) -> AnnouncementResponse:
    row = Announcement(
        **data.model_dump(),
        created_by=_actor_id(db, current_user),
    )
    try:
        db.add(row)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid announcement data",
        ) from None
    db.refresh(row)
    return _response(row)


def update(
    db: Session,
    announcement_id: UUID,
    data: AnnouncementUpdate,
) -> tuple[AnnouncementResponse, dict]:
    row = _get(db, announcement_id)
    payload = data.model_dump(exclude_unset=True)
    changed: dict[str, dict] = {}
    for field, value in payload.items():
        old = getattr(row, field)
        if old != value:
            changed[field] = {"from": old, "to": value}
            setattr(row, field, value)
    if changed:
        row.updated_at = datetime.now(timezone.utc)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid announcement data",
        ) from None
    db.refresh(row)
    return _response(row), changed


def delete(db: Session, announcement_id: UUID) -> dict:
    row = _get(db, announcement_id)
    title = row.title_th
    target = row.target
    db.delete(row)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to delete announcement",
        ) from None
    return {
        "success": True,
        "announcement_id": str(announcement_id),
        "title_th": title,
        "target": target,
    }


def list_for_student(
    db: Session,
    page: int,
    page_size: int,
) -> AnnouncementListResponse:
    """Active broadcasts targeted at ``all`` or ``student`` only."""
    priority_rank = case(
        (Announcement.priority == "critical", 0),
        (Announcement.priority == "important", 1),
        else_=2,
    )
    query = db.query(Announcement).filter(
        Announcement.is_active.is_(True),
        Announcement.target.in_(("all", "student")),
    )
    total = query.count()
    rows = (
        query.order_by(
            priority_rank,
            Announcement.created_at.desc(),
            Announcement.announcement_id.desc(),
        )
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return AnnouncementListResponse(
        items=[_response(row) for row in rows],
        page=page,
        page_size=page_size,
        total=total,
    )
