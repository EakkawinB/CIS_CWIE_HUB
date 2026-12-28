"""Security review of modules 1-3, 2026-12-25 (S4, S6, S8, S9)."""

import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi import BackgroundTasks, FastAPI, File, UploadFile
from fastapi.testclient import TestClient

from app.core.body_limit import MaxBodySizeMiddleware
from app.core.cors import allowed_origins
from app.models.user import User
from app.routers import auth as auth_router
from app.schemas.auth import OTPRequest
from app.services import otp_service
from tests.session_helpers import OTHER_ID, USER_ID, Base2b, run

KNOWN = "s1@email.kmutnb.ac.th"


def upload_app(limit: int) -> TestClient:
    app = FastAPI()
    app.add_middleware(MaxBodySizeMiddleware, max_bytes=limit)

    @app.post("/upload")
    def upload(file: UploadFile = File(...)):
        return {"size": len(file.file.read())}

    return TestClient(app)


class BodyLimitTests(unittest.TestCase):
    def test_a_body_within_the_limit_is_served(self):
        response = upload_app(10_000).post("/upload", files={"file": ("a.pdf", b"x" * 100)})
        self.assertEqual(response.json(), {"size": 100})

    def test_a_declared_length_over_the_limit_is_refused(self):
        response = upload_app(1_000).post("/upload", files={"file": ("a.pdf", b"x" * 5_000)})
        self.assertEqual(response.status_code, 413)

    def test_a_chunked_body_over_the_limit_is_refused(self):
        def chunks():
            yield b'--b\r\nContent-Disposition: form-data; name="file"; filename="a.pdf"\r\n\r\n'
            for _ in range(10):
                yield b"x" * 500
            yield b"\r\n--b--\r\n"

        response = upload_app(1_000).post(
            "/upload", content=chunks(), headers={"Content-Type": "multipart/form-data; boundary=b"}
        )
        self.assertEqual(response.status_code, 413)

    def test_the_app_has_the_limit_and_no_disabled_registration_route(self):
        from app.main import app

        self.assertIn(MaxBodySizeMiddleware, [item.cls for item in app.user_middleware])
        self.assertNotIn("/registrations", app.openapi()["paths"] if app.openapi_url else
                         [getattr(route, "path", "") for route in app.routes])


class CorsOriginTests(unittest.TestCase):
    def origins(self, app_env, frontend):
        return allowed_origins(SimpleNamespace(APP_ENV=app_env, FRONTEND_URL=frontend))

    def test_a_deployed_site_does_not_allow_localhost(self):
        self.assertEqual(self.origins("production", "https://cwie.example.ac.th"), ["https://cwie.example.ac.th"])
        self.assertEqual(self.origins("production", None), [])

    def test_a_developer_machine_keeps_localhost(self):
        for app_env, frontend in (("local", None), ("production", "http://localhost:3000")):
            with self.subTest(app_env=app_env, frontend=frontend):
                origins = self.origins(app_env, frontend)
                self.assertIn("http://localhost:3000", origins)
                self.assertIn("http://127.0.0.1:3000", origins)
                self.assertEqual(len(origins), len(set(origins)))


class SessionBindingTests(Base2b):
    real_account_check = True

    def test_a_session_does_not_follow_its_email_to_another_account(self):
        token = self.issue(user_id=USER_ID, email=KNOWN).token
        headers = {"Authorization": f"Bearer {token}"}
        self.assertEqual(self.client.get("/probe", headers=headers).status_code, 200)

        db = self.Session()
        db.query(User).filter_by(user_id=USER_ID).update({"email": "moved@email.kmutnb.ac.th"})
        db.commit()
        db.query(User).filter_by(user_id=OTHER_ID).update({"email": KNOWN})
        db.commit()
        db.close()

        self.assertEqual(self.client.get("/probe", headers=headers).status_code, 401)


class TimingTests(Base2b):
    def setUp(self):
        super().setUp()
        for target in ("app.core.rate_limit.get_redis", "app.services.otp_service.get_redis"):
            p = patch(target, new=AsyncMock(return_value=self.redis))
            p.start()
            self.addCleanup(p.stop)
        self.mail = AsyncMock()
        self.mail.send_otp_email.return_value = True
        self.mail.send_lockout_email.return_value = True
        p = patch.object(otp_service, "get_email_service", return_value=self.mail)
        p.start()
        self.addCleanup(p.stop)
        p = patch.object(auth_router, "_lookup_role",
                         side_effect=lambda email, db: ("student", "1") if email == KNOWN else None)
        self.lookup = p.start()
        self.addCleanup(p.stop)

    def test_no_account_is_looked_up_before_the_request_is_answered(self):
        db = self.Session()
        self.addCleanup(db.close)
        background = BackgroundTasks()
        request = SimpleNamespace(client=SimpleNamespace(host="203.0.113.7"))

        run(auth_router.request_otp(OTPRequest(email=KNOWN), request, background, db))
        self.lookup.assert_not_called()
        self.mail.send_otp_email.assert_not_awaited()

        run(background())
        self.mail.send_otp_email.assert_awaited_once()

    def test_the_lockout_notice_goes_out_after_the_answer(self):
        background = BackgroundTasks()
        for _ in range(4):
            run(otp_service.verify_otp(KNOWN, "student", "000000", "1.1.1.1", background=background))
        with self.assertRaises(otp_service.OTPLockedError):
            run(otp_service.verify_otp(KNOWN, "student", "000000", "1.1.1.1", background=background))
        self.mail.send_lockout_email.assert_not_awaited()

        run(background())
        self.mail.send_lockout_email.assert_awaited_once()

    def test_the_locking_answer_still_sends_the_notice(self):
        for _ in range(5):
            response = self.client.post("/auth/verify-otp", json={"email": KNOWN, "otp": "000000"})
        self.assertEqual(response.status_code, 429, response.text)
        self.assertIn("Retry-After", response.headers)
        self.mail.send_lockout_email.assert_awaited_once()


if __name__ == "__main__":
    unittest.main()
