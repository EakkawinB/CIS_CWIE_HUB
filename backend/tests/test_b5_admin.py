"""Offline tests for Batch B5 announcements, settings, and backups."""

import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from uuid import UUID, uuid4

os.environ["PYTHONDONTWRITEBYTECODE"] = "1"

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool


@compiles(JSONB, "sqlite")
def _compile_jsonb_for_sqlite(type_, compiler, **kw):
    return "JSON"


from app import models  # noqa: E402,F401
from app.core.security import create_access_token  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.models.announcement import Announcement  # noqa: E402
from app.models.audit_log import AuditLog  # noqa: E402
from app.models.backup_snapshot import BackupSnapshot  # noqa: E402
from app.models.user import User  # noqa: E402
from app.routers import announcement as announcement_router  # noqa: E402
from app.routers import backup as backup_router  # noqa: E402
from app.routers import system as system_router  # noqa: E402
from app.services import backup_service  # noqa: E402
from app.services import otp_service  # noqa: E402


test_app = FastAPI()
test_app.include_router(announcement_router.router)
test_app.include_router(system_router.router)
test_app.include_router(backup_router.router)

ADMIN_USER_ID = UUID("c0000000-0000-4000-8000-0000000000b5")
STAFF_USER_ID = UUID("c0000000-0000-4000-8000-0000000000b6")
STUDENT_USER_ID = UUID("c0000000-0000-4000-8000-0000000000b7")
ADVISOR_USER_ID = UUID("c0000000-0000-4000-8000-0000000000b8")
MENTOR_USER_ID = UUID("c0000000-0000-4000-8000-0000000000b9")
ADMIN_EMAIL = "admin-b5@example.test"
STAFF_EMAIL = "staff-b5@example.test"
STUDENT_EMAIL = "student-b5@example.test"
ADVISOR_EMAIL = "advisor-b5@example.test"
MENTOR_EMAIL = "mentor-b5@example.test"


class B5AdminTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )

        @event.listens_for(self.engine, "connect")
        def _register_uuid_function(dbapi_connection, _record):
            dbapi_connection.create_function(
                "gen_random_uuid", 0, lambda: uuid4().hex
            )

        Base.metadata.create_all(self.engine)
        self.SessionLocal = sessionmaker(
            bind=self.engine, autoflush=False, autocommit=False
        )

        def override_get_db():
            db = self.SessionLocal()
            try:
                yield db
            finally:
                db.close()

        test_app.dependency_overrides[get_db] = override_get_db
        self.client = TestClient(test_app)
        self.addCleanup(test_app.dependency_overrides.pop, get_db, None)
        self.addCleanup(self.engine.dispose)

        self.tempdir = tempfile.TemporaryDirectory()
        self.backup_dir = Path(self.tempdir.name)
        self.addCleanup(self.tempdir.cleanup)
        self.backup_dir_patch = patch.object(
            backup_service, "BACKUP_DIR", self.backup_dir
        )
        self.backup_dir_patch.start()
        self.addCleanup(self.backup_dir_patch.stop)
        self.session_patch = patch.object(
            backup_service, "SessionLocal", self.SessionLocal
        )
        self.session_patch.start()
        self.addCleanup(self.session_patch.stop)

        self._seed()
        self.admin_headers = self._headers(
            ADMIN_USER_ID, ADMIN_EMAIL, "admin"
        )
        self.staff_headers = self._headers(
            STAFF_USER_ID, STAFF_EMAIL, "staff"
        )
        self.student_headers = self._headers(
            STUDENT_USER_ID, STUDENT_EMAIL, "student"
        )
        self.advisor_headers = self._headers(
            ADVISOR_USER_ID, ADVISOR_EMAIL, "advisor"
        )
        self.mentor_headers = self._headers(
            MENTOR_USER_ID, MENTOR_EMAIL, "mentor"
        )

    def _seed(self):
        db = self.SessionLocal()
        db.add_all(
            [
                User(
                    user_id=ADMIN_USER_ID,
                    email=ADMIN_EMAIL,
                    role="admin",
                    status="active",
                    is_active=True,
                ),
                User(
                    user_id=STAFF_USER_ID,
                    email=STAFF_EMAIL,
                    role="staff",
                    status="active",
                    is_active=True,
                ),
                User(
                    user_id=STUDENT_USER_ID,
                    email=STUDENT_EMAIL,
                    role="student",
                    status="active",
                    is_active=True,
                ),
                User(
                    user_id=ADVISOR_USER_ID,
                    email=ADVISOR_EMAIL,
                    role="advisor",
                    status="active",
                    is_active=True,
                ),
                User(
                    user_id=MENTOR_USER_ID,
                    email=MENTOR_EMAIL,
                    role="mentor",
                    status="active",
                    is_active=True,
                ),
            ]
        )
        db.commit()
        db.close()

    @staticmethod
    def _headers(user_id, email, role):
        token = create_access_token(str(user_id), email, role)
        return {"Authorization": f"Bearer {token}"}

    @staticmethod
    def _announcement(**overrides):
        data = {
            "title_th": "ประกาศทดสอบ",
            "title_en": "Test announcement",
            "body_th": "เนื้อหาประกาศทดสอบ",
            "body_en": "Test announcement body",
            "priority": "normal",
            "target": "all",
            "is_active": True,
        }
        data.update(overrides)
        return data

    def _create(self, headers=None, **overrides):
        return self.client.post(
            "/admin/announcements",
            json=self._announcement(**overrides),
            headers=headers or self.admin_headers,
        )

    def _audit_count(self, action_code):
        db = self.SessionLocal()
        try:
            return (
                db.query(AuditLog)
                .filter(AuditLog.action_code == action_code)
                .count()
            )
        finally:
            db.close()

    def test_admin_announcement_crud_and_audit(self):
        response = self._create()
        self.assertEqual(response.status_code, 201, response.text)
        body = response.json()
        self.assertEqual(body["title_th"], "ประกาศทดสอบ")
        self.assertEqual(body["created_by"], str(ADMIN_USER_ID))
        announcement_id = body["announcement_id"]

        listed = self.client.get(
            "/admin/announcements?search=ทดสอบ",
            headers=self.admin_headers,
        )
        self.assertEqual(listed.status_code, 200, listed.text)
        self.assertEqual(listed.json()["total"], 1)
        self.assertEqual(len(listed.json()["items"]), 1)

        fetched = self.client.get(
            f"/admin/announcements/{announcement_id}",
            headers=self.admin_headers,
        )
        self.assertEqual(fetched.status_code, 200, fetched.text)
        self.assertEqual(fetched.json()["title_en"], "Test announcement")

        updated = self.client.patch(
            f"/admin/announcements/{announcement_id}",
            json={"title_th": "ประกาศแก้ไข", "priority": "critical"},
            headers=self.admin_headers,
        )
        self.assertEqual(updated.status_code, 200, updated.text)
        self.assertEqual(updated.json()["title_th"], "ประกาศแก้ไข")
        self.assertEqual(updated.json()["priority"], "critical")

        deleted = self.client.delete(
            f"/admin/announcements/{announcement_id}",
            headers=self.admin_headers,
        )
        self.assertEqual(deleted.status_code, 200, deleted.text)
        self.assertEqual(deleted.json()["success"], True)
        missing = self.client.get(
            f"/admin/announcements/{announcement_id}",
            headers=self.admin_headers,
        )
        self.assertEqual(missing.status_code, 404, missing.text)

        self.assertEqual(self._audit_count("announcement.create"), 1)
        self.assertEqual(self._audit_count("announcement.update"), 1)
        self.assertEqual(self._audit_count("announcement.delete"), 1)

    def test_student_feed_target_active_priority(self):
        critical = self._create(
            title_th="Critical all",
            priority="critical",
            target="all",
        ).json()
        important = self._create(
            title_th="Important student",
            priority="important",
            target="student",
        ).json()
        advisor_only = self._create(
            title_th="Advisor only",
            priority="critical",
            target="advisor",
        ).json()
        inactive = self._create(
            title_th="Inactive student",
            target="student",
            is_active=False,
        ).json()

        response = self.client.get(
            "/students/me/announcements",
            headers=self.student_headers,
        )
        self.assertEqual(response.status_code, 200, response.text)
        items = response.json()["items"]
        self.assertEqual(
            [item["title_th"] for item in items],
            ["Critical all", "Important student"],
        )
        ids = {item["announcement_id"] for item in items}
        self.assertNotIn(advisor_only["announcement_id"], ids)
        self.assertNotIn(inactive["announcement_id"], ids)
        self.assertIn(critical["announcement_id"], ids)
        self.assertIn(important["announcement_id"], ids)

        paged = self.client.get(
            "/students/me/announcements?page=1&page_size=1",
            headers=self.student_headers,
        )
        self.assertEqual(paged.status_code, 200, paged.text)
        self.assertEqual(paged.json()["total"], 2)
        self.assertEqual(len(paged.json()["items"]), 1)

    def test_announcement_validation_rbac_and_sqli(self):
        for payload in (
            {**self._announcement(), "title_en": None},
            {**self._announcement(), "title_th": "   "},
            {**self._announcement(), "priority": "urgent"},
            {**self._announcement(), "target": "everyone"},
            {**self._announcement(), "extra": "nope"},
        ):
            response = self.client.post(
                "/admin/announcements",
                json=payload,
                headers=self.admin_headers,
            )
            self.assertEqual(response.status_code, 422, response.text)

        created = self._create().json()
        null_update = self.client.patch(
            f"/admin/announcements/{created['announcement_id']}",
            json={"title_th": None},
            headers=self.admin_headers,
        )
        self.assertEqual(null_update.status_code, 422, null_update.text)
        empty_update = self.client.patch(
            f"/admin/announcements/{created['announcement_id']}",
            json={},
            headers=self.admin_headers,
        )
        self.assertEqual(empty_update.status_code, 422, empty_update.text)

        self.assertEqual(
            self._create(headers=self.student_headers).status_code, 403
        )
        self.assertEqual(
            self._create(headers=self.staff_headers).status_code, 403
        )
        self.assertEqual(
            self.client.get(
                "/admin/announcements", headers=self.student_headers
            ).status_code,
            403,
        )
        for headers in (
            self.staff_headers,
            self.advisor_headers,
            self.mentor_headers,
        ):
            self.assertEqual(
                self.client.get(
                    "/admin/announcements", headers=headers
                ).status_code,
                403,
            )
        self.assertEqual(
            self.client.get(
                "/students/me/announcements", headers=self.admin_headers
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.get("/admin/announcements").status_code,
            401,
        )

        sqli = self.client.get(
            "/admin/announcements?search=%27%20OR%201%3D1%20--",
            headers=self.admin_headers,
        )
        self.assertEqual(sqli.status_code, 200, sqli.text)
        self.assertEqual(sqli.json()["total"], 0)

    def test_settings_admin_patch_audit_and_public_status(self):
        initial = self.client.get(
            "/admin/settings", headers=self.admin_headers
        )
        self.assertEqual(initial.status_code, 200, initial.text)
        self.assertEqual(
            initial.json()["maintenance_mode"], False
        )
        self.assertEqual(initial.json()["otp_ttl_seconds"], 180)
        self.assertEqual(initial.json()["max_upload_size_mb"], 10)
        self.assertIsNone(initial.json()["updated_by"])

        public_before = self.client.get("/system/status")
        self.assertEqual(public_before.status_code, 200)
        self.assertEqual(
            set(public_before.json().keys()), {"maintenance_mode"}
        )
        self.assertEqual(public_before.json()["maintenance_mode"], False)

        updated = self.client.patch(
            "/admin/settings",
            json={
                "maintenance_mode": True,
                "max_upload_size_mb": 50,
            },
            headers=self.admin_headers,
        )
        self.assertEqual(updated.status_code, 200, updated.text)
        self.assertEqual(updated.json()["maintenance_mode"], True)
        self.assertEqual(updated.json()["otp_ttl_seconds"], 180)
        self.assertEqual(updated.json()["max_upload_size_mb"], 50)
        self.assertEqual(updated.json()["updated_by"], str(ADMIN_USER_ID))

        again = self.client.get(
            "/admin/settings", headers=self.admin_headers
        )
        self.assertEqual(again.status_code, 200, again.text)
        self.assertEqual(again.json()["maintenance_mode"], True)

        public_after = self.client.get("/system/status")
        self.assertEqual(public_after.status_code, 200)
        self.assertEqual(
            set(public_after.json().keys()), {"maintenance_mode"}
        )
        self.assertEqual(public_after.json()["maintenance_mode"], True)

        db = self.SessionLocal()
        try:
            audit = (
                db.query(AuditLog)
                .filter(AuditLog.action_code == "admin.settings.update")
                .one()
            )
            self.assertEqual(audit.target_type, "system_settings")
            self.assertEqual(audit.target_id, "1")
            self.assertIn("maintenance_mode", audit.details["changes"])
        finally:
            db.close()

        # Stored only: the OTP policy is untouched by this API.
        self.assertEqual(otp_service.OTP_TTL, 180)
        service_source = Path(
            "app/services/otp_service.py"
        ).read_text(encoding="utf-8")
        auth_source = Path("app/routers/auth.py").read_text(
            encoding="utf-8"
        )
        self.assertNotIn("system_setting", service_source)
        self.assertNotIn("system_setting", auth_source)

    def test_settings_refuses_otp_changes_until_the_backend_reads_them(self):
        def patch_settings(payload):
            return self.client.patch(
                "/admin/settings", json=payload, headers=self.admin_headers
            )

        refused = patch_settings(
            {"otp_ttl_seconds": 240, "maintenance_mode": True}
        )
        self.assertEqual(refused.status_code, 409, refused.text)
        current = self.client.get(
            "/admin/settings", headers=self.admin_headers
        ).json()
        self.assertEqual(current["otp_ttl_seconds"], 180)
        self.assertFalse(current["maintenance_mode"])
        with self.SessionLocal() as db:
            self.assertEqual(
                db.query(AuditLog)
                .filter(AuditLog.action_code == "admin.settings.update")
                .count(),
                0,
            )

        # Sending the value that is already set is not a change.
        unchanged = patch_settings(
            {"otp_ttl_seconds": 180, "maintenance_mode": True}
        )
        self.assertEqual(unchanged.status_code, 200, unchanged.text)
        self.assertTrue(unchanged.json()["maintenance_mode"])

    def test_settings_validation_and_rbac(self):
        for payload in (
            {"otp_ttl_seconds": 10},
            {"otp_ttl_seconds": 4000},
            {"max_upload_size_mb": 0},
            {"max_upload_size_mb": 2048},
            {},
            {"maintenance_mode": "yes"},
            {"unknown": True},
        ):
            response = self.client.patch(
                "/admin/settings",
                json=payload,
                headers=self.admin_headers,
            )
            self.assertEqual(response.status_code, 422, response.text)

        for headers in (
            self.staff_headers,
            self.student_headers,
            self.advisor_headers,
            self.mentor_headers,
        ):
            self.assertEqual(
                self.client.get(
                    "/admin/settings", headers=headers
                ).status_code,
                403,
            )
            self.assertEqual(
                self.client.patch(
                    "/admin/settings",
                    json={"maintenance_mode": True},
                    headers=headers,
                ).status_code,
                403,
            )
        self.assertEqual(
            self.client.get("/admin/settings").status_code, 401
        )

    def test_backup_trigger_list_download_and_audit(self):
        with patch.object(
            backup_service,
            "run_backup_job",
            side_effect=lambda _backup_id: None,
        ) as job:
            response = self.client.post(
                "/admin/backups", headers=self.admin_headers
            )
        self.assertTrue(job.called)
        self.assertEqual(response.status_code, 202, response.text)
        body = response.json()
        self.assertEqual(body["status"], "pending")
        backup_id = body["backup_id"]
        self.assertTrue(body["prefix"].startswith("api_"))
        self.assertEqual(self._audit_count("admin.backup.create"), 1)

        duplicate = self.client.post(
            "/admin/backups", headers=self.admin_headers
        )
        self.assertEqual(duplicate.status_code, 409, duplicate.text)

        listed = self.client.get(
            "/admin/backups", headers=self.admin_headers
        )
        self.assertEqual(listed.status_code, 200, listed.text)
        self.assertEqual(listed.json()["total"], 1)
        self.assertEqual(listed.json()["items"][0]["status"], "pending")
        filtered = self.client.get(
            "/admin/backups?status=completed",
            headers=self.admin_headers,
        )
        self.assertEqual(filtered.status_code, 200, filtered.text)
        self.assertEqual(filtered.json()["total"], 0)

        not_ready = self.client.get(
            f"/admin/backups/{backup_id}/download",
            headers=self.admin_headers,
        )
        self.assertEqual(not_ready.status_code, 409, not_ready.text)

        db = self.SessionLocal()
        try:
            row = db.get(BackupSnapshot, UUID(backup_id))
            filename = f"{row.prefix}_manifest.txt"
            row.status = "completed"
            row.manifest_filename = filename
            row.size_bytes = 12
            db.commit()
        finally:
            db.close()
        (self.backup_dir / filename).write_text(
            "B5 backup manifest\n", encoding="utf-8"
        )

        downloaded = self.client.get(
            f"/admin/backups/{backup_id}/download?artifact=manifest",
            headers=self.admin_headers,
        )
        self.assertEqual(downloaded.status_code, 200, downloaded.text)
        self.assertIn("B5 backup manifest", downloaded.text)
        self.assertEqual(self._audit_count("admin.backup.download"), 1)

        for headers in (
            self.staff_headers,
            self.student_headers,
            self.advisor_headers,
            self.mentor_headers,
        ):
            self.assertEqual(
                self.client.get(
                    "/admin/backups", headers=headers
                ).status_code,
                403,
            )
            self.assertEqual(
                self.client.post(
                    "/admin/backups", headers=headers
                ).status_code,
                403,
            )
        self.assertEqual(
            self.client.get("/admin/backups").status_code, 401
        )

    def test_backup_job_success_and_failure(self):
        db = self.SessionLocal()
        try:
            snapshot = backup_service.create_snapshot(
                db, {"email": ADMIN_EMAIL, "role": "admin"}
            )
        finally:
            db.close()
        backup_id = snapshot.backup_id
        db = self.SessionLocal()
        try:
            row = db.get(BackupSnapshot, backup_id)
            paths = backup_service._expected_paths(row.prefix)
        finally:
            db.close()
        for path in paths.values():
            path.write_bytes(b"x" * 7)

        with patch.object(
            backup_service.subprocess,
            "run",
            return_value=SimpleNamespace(
                returncode=0, stdout="ok", stderr=""
            ),
        ) as run:
            backup_service.run_backup_job(backup_id)
        self.assertTrue(run.called)
        db = self.SessionLocal()
        try:
            row = db.get(BackupSnapshot, backup_id)
            self.assertEqual(row.status, "completed")
            self.assertEqual(row.size_bytes, 21)
            self.assertEqual(row.schema_filename, paths["schema"].name)
            self.assertIsNotNone(row.completed_at)
        finally:
            db.close()
        self.assertEqual(self._audit_count("admin.backup.completed"), 1)

        db = self.SessionLocal()
        try:
            snapshot = backup_service.create_snapshot(
                db, {"email": ADMIN_EMAIL, "role": "admin"}
            )
        finally:
            db.close()
        failed_id = snapshot.backup_id
        db = self.SessionLocal()
        try:
            row = db.get(BackupSnapshot, failed_id)
            failed_paths = backup_service._expected_paths(row.prefix)
        finally:
            db.close()
        for path in failed_paths.values():
            path.write_bytes(b"partial")

        with patch.object(
            backup_service.subprocess,
            "run",
            return_value=SimpleNamespace(
                returncode=1,
                stdout="",
                stderr="postgresql://user:secret@host/db password=topsecret",
            ),
        ):
            backup_service.run_backup_job(failed_id)

        db = self.SessionLocal()
        try:
            row = db.get(BackupSnapshot, failed_id)
            self.assertEqual(row.status, "failed")
            self.assertIn("Backup failed", row.error_message)
            self.assertNotIn("postgresql", row.error_message.lower())
            self.assertNotIn("secret", row.error_message.lower())
        finally:
            db.close()
        for path in failed_paths.values():
            self.assertFalse(path.exists())
        self.assertEqual(self._audit_count("admin.backup.failed"), 1)

    def test_backup_download_rejects_traversal_and_missing_file(self):
        db = self.SessionLocal()
        try:
            row = BackupSnapshot(
                prefix="manual_prefix",
                status="completed",
                manifest_filename="../outside.txt",
                created_by=ADMIN_USER_ID,
            )
            db.add(row)
            db.commit()
            backup_id = row.backup_id
        finally:
            db.close()
        outside = self.backup_dir.parent / "outside.txt"
        outside.write_text("do not serve", encoding="utf-8")
        response = self.client.get(
            f"/admin/backups/{backup_id}/download?artifact=manifest",
            headers=self.admin_headers,
        )
        self.assertEqual(response.status_code, 400, response.text)
        self.assertNotIn("do not serve", response.text)

        db = self.SessionLocal()
        try:
            row = db.get(BackupSnapshot, backup_id)
            row.manifest_filename = "manual_prefix_manifest.txt"
            db.commit()
        finally:
            db.close()
        missing = self.client.get(
            f"/admin/backups/{backup_id}/download?artifact=manifest",
            headers=self.admin_headers,
        )
        self.assertEqual(missing.status_code, 404, missing.text)

        db = self.SessionLocal()
        try:
            row = db.get(BackupSnapshot, backup_id)
            row.manifest_filename = "../manual_prefix_manifest.txt"
            db.commit()
        finally:
            db.close()
        unsafe = self.client.get(
            f"/admin/backups/{backup_id}/download?artifact=manifest",
            headers=self.admin_headers,
        )
        self.assertEqual(unsafe.status_code, 400, unsafe.text)
