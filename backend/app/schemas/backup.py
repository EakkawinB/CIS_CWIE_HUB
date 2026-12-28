from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict


BackupStatus = Literal["pending", "running", "completed", "failed"]
BackupArtifact = Literal["schema", "data", "manifest"]


class BackupSnapshotResponse(BaseModel):
    backup_id: UUID
    prefix: str
    status: BackupStatus
    schema_filename: str | None = None
    data_filename: str | None = None
    manifest_filename: str | None = None
    size_bytes: int | None = None
    error_message: str | None = None
    created_by: UUID | None = None
    created_at: datetime
    started_at: datetime | None = None
    completed_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class BackupListResponse(BaseModel):
    items: list[BackupSnapshotResponse]
    page: int
    page_size: int
    total: int
