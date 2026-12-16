"""R18: OTP expires in 5 minutes and a lockout lasts 10 minutes.

The two numbers are config (``OTP_TTL_SECONDS`` / ``OTP_LOCK_SECONDS``), so the
service, both e-mail texts and the stored policy all have to follow them.
"""
import unittest
from pathlib import Path
from unittest.mock import patch

from alembic.config import Config
from alembic.script import ScriptDirectory

from app.config import Settings, settings
from app.models.system_setting import SystemSetting
from app.services import otp_service, public_service, system_setting_service
from app.services.email_service import EmailService


class OtpPolicyConfigTests(unittest.TestCase):
    def test_config_defaults_are_five_and_ten_minutes(self):
        self.assertEqual(Settings.model_fields["OTP_TTL_SECONDS"].default, 300)
        self.assertEqual(Settings.model_fields["OTP_LOCK_SECONDS"].default, 600)

    def test_service_uses_the_configured_values(self):
        self.assertEqual(otp_service.OTP_TTL, settings.OTP_TTL_SECONDS)
        self.assertEqual(otp_service.OTP_LOCK_TTL, settings.OTP_LOCK_SECONDS)

    def test_stored_policy_defaults_match_the_runtime(self):
        self.assertEqual(public_service.DEFAULT_OTP_POLICY.expires_seconds, settings.OTP_TTL_SECONDS)
        self.assertEqual(public_service.DEFAULT_OTP_POLICY.lock_seconds, settings.OTP_LOCK_SECONDS)
        self.assertEqual(system_setting_service.DEFAULT_OTP_TTL_SECONDS, settings.OTP_TTL_SECONDS)
        ttl = SystemSetting.__table__.c.otp_ttl_seconds
        lock = SystemSetting.__table__.c.otp_lock_seconds
        self.assertEqual(ttl.default.arg, settings.OTP_TTL_SECONDS)
        self.assertEqual(str(ttl.server_default.arg), str(settings.OTP_TTL_SECONDS))
        self.assertEqual(lock.default.arg, settings.OTP_LOCK_SECONDS)
        self.assertEqual(str(lock.server_default.arg), str(settings.OTP_LOCK_SECONDS))

    def test_otp_email_states_the_configured_expiry(self):
        with patch.object(settings, "OTP_TTL_SECONDS", 600):
            _, html_body, text_body = EmailService()._create_otp_email(
                "a@email.kmutnb.ac.th", "123456", "student"
            )
        self.assertIn("10 นาที", html_body)
        self.assertIn("10 นาที", text_body)
        self.assertNotIn("5 นาที", text_body)

    def test_lockout_email_states_the_configured_lock(self):
        with patch.object(settings, "OTP_LOCK_SECONDS", 1200):
            _, html_body, text_body = EmailService()._create_lockout_email(
                "a@email.kmutnb.ac.th", "student"
            )
        self.assertIn("20 นาที", html_body)
        self.assertIn("20 นาที", text_body)
        self.assertNotIn("15 นาที", text_body)

    def test_lockout_email_says_ten_minutes_by_default(self):
        _, _, text_body = EmailService()._create_lockout_email(
            "a@email.kmutnb.ac.th", "student"
        )
        self.assertIn("10 นาที", text_body)

    def test_migration_moves_the_stored_policy_to_the_new_values(self):
        cfg = Config(str(Path("alembic.ini")))
        cfg.set_main_option("script_location", "alembic")
        script = ScriptDirectory.from_config(cfg)
        self.assertEqual(len(script.get_heads()), 1)
        # Look the revision up by id: later revisions sit on top of it.
        revision = script.get_revision("b7d2f4a1c953")
        self.assertEqual(revision.down_revision, "e959a5da0771")
        source = Path(revision.path).read_text(encoding="utf-8")
        for needle in ("300", "600", "180", "900", "def downgrade"):
            self.assertIn(needle, source)


if __name__ == "__main__":
    unittest.main()
