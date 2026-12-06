"""Logical database backup snapshots (Batch B5).

The dump itself is produced by the existing ``scripts/db_backup.py`` in a
background task. The API only stores metadata and serves the exact filenames
that were generated for that snapshot; no caller-supplied path is accepted.
"""

from __future__ import annotations

import logging
import os
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.backup_snapshot import BackupSnapshot
from app.models.user import User
from app.schemas.backup import BackupListResponse, BackupSnapshotResponse
from app.services.audit_service import record_audit


logger = logging.getLogger(__name__)

BACKEND_DIR = Path(__file__).resolve().parents[2]
BACKUP_DIR = Path(
    os.environ.get("BACKUP_DIR", str(BACKEND_DIR / "backups"))
).resolve()
BACKUP_SCRIPT = BACKEND_DIR / "scripts" / "db_backup.py"
BACKUP_TIMEOUT_SECONDS = int(
    os.environ.get("BACKUP_TIMEOUT_SECONDS", "600")
)

_ARTIFACT_ATTR = {
    "schema": "schema_filename",
    "data": "data_filename",
    "manifest": "manifest_filename",
}
ARTIFACT_MEDIA = {
    "schema": "application/gzip",
    "data": "application/gzip",
    "manifest": "text/plain; charset=utf-8",
}


class BackupJobError(RuntimeError):
    """Safe-to-store failure reason; never contains connection details."""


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


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _prefix() -> str:
    return f"api_{_now().strftime('%Y%m%dT%H%M%SZ')}_{uuid4().hex[:8]}"


def _filenames(prefix: str) -> dict[str, str]:
    return {
        "schema_filename": f"{prefix}_schema.sql.gz",
        "data_filename": f"{prefix}_data.sql.gz",
        "manifest_filename": f"{prefix}_manifest.txt",
    }


def _expected_paths(prefix: str) -> dict[str, Path]:
    names = _filenames(prefix)
    return {
        artifact: BACKUP_DIR / names[f"{artifact}_filename"]
        for artifact in _ARTIFACT_ATTR
    }


def _safe_path(filename: str) -> Path:
    """Resolve a stored filename strictly inside ``BACKUP_DIR``."""
    if (
        not filename
        or filename != os.path.basename(filename)
        or "/" in filename
        or "\\" in filename
        or filename in {".", ".."}
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid backup filename",
        )
    path = (BACKUP_DIR / filename).resolve()
    if path.parent != BACKUP_DIR or not path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Backup file not found",
        )
    return path


def _response(row: BackupSnapshot) -> BackupSnapshotResponse:
    return BackupSnapshotResponse.model_validate(row)


def create_snapshot(
    db: Session,
    current_user: dict | None,
) -> BackupSnapshotResponse:
    active = (
        db.query(BackupSnapshot)
        .filter(BackupSnapshot.status.in_(("pending", "running")))
        .first()
    )
    if active is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A backup is already pending or running",
        )

    prefix = _prefix()
    row = BackupSnapshot(
        prefix=prefix,
        status="pending",
        created_by=_actor_id(db, current_user),
        **_filenames(prefix),
    )
    try:
        db.add(row)
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to create backup snapshot",
        ) from None
    db.refresh(row)
    return _response(row)


def get_snapshot(db: Session, backup_id: UUID) -> BackupSnapshot:
    row = db.get(BackupSnapshot, backup_id)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Backup snapshot not found",
        )
    return row


def list_snapshots(
    db: Session,
    status_filter: str | None,
    page: int,
    page_size: int,
) -> BackupListResponse:
    query = db.query(BackupSnapshot)
    if status_filter:
        query = query.filter(BackupSnapshot.status == status_filter)
    total = query.count()
    rows = (
        query.order_by(
            BackupSnapshot.created_at.desc(),
            BackupSnapshot.backup_id.desc(),
        )
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return BackupListResponse(
        items=[_response(row) for row in rows],
        page=page,
        page_size=page_size,
        total=total,
    )


def download_path(
    db: Session,
    backup_id: UUID,
    artifact: str,
) -> tuple[Path, str]:
    row = get_snapshot(db, backup_id)
    if row.status != "completed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Backup is not ready for download",
        )

    attr = _ARTIFACT_ATTR[artifact]
    filename = getattr(row, attr)
    if not filename:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Backup artifact is not available",
        )
    if filename != _filenames(row.prefix)[attr]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid backup filename",
        )
    return _safe_path(filename), ARTIFACT_MEDIA[artifact]


def _failure_message(exc: Exception) -> str:
    if isinstance(exc, BackupJobError):
        return f"Backup failed: {exc}"[:500]
    if isinstance(exc, subprocess.TimeoutExpired):
        return "Backup failed: timeout"
    return "Backup failed: internal error"


def _audit_job(db: Session, row: BackupSnapshot, action: str) -> None:
    actor = None
    if row.created_by is not None:
        creator = db.get(User, row.created_by)
        if creator is not None:
            actor = {"email": creator.email, "role": creator.role}
    record_audit(
        db,
        actor,
        None,
        action,
        target_type="backup_snapshot",
        target_id=row.backup_id,
        status="success" if row.status == "completed" else "failure",
        details={
            "prefix": row.prefix,
            "status": row.status,
            "size_bytes": row.size_bytes,
        },
    )


def run_backup_job(backup_id: UUID) -> None:
    """Background task: run the dump script and update the snapshot row."""
    db = SessionLocal()
    row: BackupSnapshot | None = None
    paths: dict[str, Path] = {}
    try:
        row = db.get(BackupSnapshot, backup_id)
        if row is None:
            return
        paths = _expected_paths(row.prefix)
        row.status = "running"
        row.started_at = _now()
        row.error_message = None
        db.commit()

        try:
            BACKUP_DIR.mkdir(parents=True, exist_ok=True)
            result = subprocess.run(
                [
                    sys.executable,
                    str(BACKUP_SCRIPT),
                    "--out-dir",
                    str(BACKUP_DIR),
                    "--prefix",
                    row.prefix,
                ],
                cwd=str(BACKEND_DIR),
                capture_output=True,
                text=True,
                timeout=BACKUP_TIMEOUT_SECONDS,
            )
            if result.returncode != 0:
                logger.error(
                    "db_backup.py failed for %s: %s",
                    row.prefix,
                    (result.stderr or "")[-2000:],
                )
                raise BackupJobError(
                    f"script exited with code {result.returncode}"
                )
            if not all(path.is_file() for path in paths.values()):
                raise BackupJobError("output files are missing")

            row.schema_filename = paths["schema"].name
            row.data_filename = paths["data"].name
            row.manifest_filename = paths["manifest"].name
            row.size_bytes = sum(path.stat().st_size for path in paths.values())
            row.status = "completed"
            row.completed_at = _now()
            db.commit()
            _audit_job(db, row, "admin.backup.completed")
        except Exception as exc:
            logger.exception("backup job failed for %s", backup_id)
            db.rollback()
            row = db.get(BackupSnapshot, backup_id)
            if row is None:
                return
            row.status = "failed"
            row.error_message = _failure_message(exc)
            row.completed_at = _now()
            db.commit()
            for path in paths.values():
                try:
                    path.unlink(missing_ok=True)
                except OSError:
                    logger.exception("could not remove partial backup file")
            _audit_job(db, row, "admin.backup.failed")
    finally:
        db.close()
