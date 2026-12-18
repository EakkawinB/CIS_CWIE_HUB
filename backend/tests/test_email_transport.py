"""Offline tests for the OTP email transport switch.

No real SMTP or Resend call is made: ``smtplib.SMTP`` is replaced with a fake
in-process class.
"""

import asyncio
import unittest
from unittest.mock import patch

from app.config import Settings, settings
from app.services.email_service import EmailService


class FakeSMTP:
    instances = []

    def __init__(self, host, port, timeout=None):
        self.host = host
        self.port = port
        self.timeout = timeout
        self.messages = []
        FakeSMTP.instances.append(self)

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        return False

    def send_message(self, message):
        self.messages.append(message)


class EmailTransportTests(unittest.TestCase):
    def setUp(self):
        FakeSMTP.instances = []
        self.service = EmailService()

    def _send(self):
        return asyncio.run(
            self.service.send_otp_email(
                "student@example.com",
                "123456",
                "student",
            )
        )

    def test_smtp_transport_sends_html_and_text(self):
        with (
            patch.object(settings, "EMAIL_TRANSPORT", "smtp"),
            patch.object(settings, "SMTP_HOST", "mailpit.test"),
            patch.object(settings, "SMTP_PORT", 1025),
            patch("app.services.email_service.smtplib.SMTP", FakeSMTP),
        ):
            result = self._send()

        self.assertTrue(result)
        self.assertEqual(len(FakeSMTP.instances), 1)
        smtp = FakeSMTP.instances[0]
        self.assertEqual(smtp.host, "mailpit.test")
        self.assertEqual(smtp.port, 1025)

        message = smtp.messages[0]
        self.assertEqual(message["To"], "student@example.com")
        self.assertIn("OTP", message["Subject"])

        payloads = {
            part.get_content_type(): part.get_content()
            for part in message.walk()
            if part.get_content_type() in {"text/plain", "text/html"}
        }
        self.assertIn("123456", payloads["text/plain"])
        self.assertIn("123456", payloads["text/html"])
        self.assertIn('dir="ltr"', payloads["text/html"])

    def test_smtp_failure_returns_false(self):
        class BrokenSMTP(FakeSMTP):
            def send_message(self, message):
                raise OSError("mailpit is down")

        with (
            patch.object(settings, "EMAIL_TRANSPORT", "smtp"),
            patch("app.services.email_service.smtplib.SMTP", BrokenSMTP),
        ):
            result = self._send()

        self.assertFalse(result)

    def _send_with(self, smtp_class, app_env):
        """Send one OTP through ``smtp_class``; return the result and what was printed."""
        with (
            patch.object(settings, "EMAIL_TRANSPORT", "smtp"),
            patch.object(settings, "SMTP_HOST", "127.0.0.1"),
            patch.object(settings, "SMTP_PORT", 1025),
            patch.object(settings, "APP_ENV", app_env),
            patch("app.services.email_service.smtplib.SMTP", smtp_class),
            patch("builtins.print") as mock_print,
        ):
            result = self._send()
        return result, "".join(str(call.args) for call in mock_print.call_args_list)

    def test_unreachable_smtp_prints_the_otp_on_a_local_machine(self):
        class Refused:
            def __init__(self, host, port, timeout=None):
                raise ConnectionRefusedError("connection refused")

        result, printed = self._send_with(Refused, "local")

        self.assertTrue(result)
        self.assertIn("123456", printed)
        self.assertIn("student@example.com", printed)

    def test_unreachable_smtp_fails_closed_everywhere_else(self):
        class Refused:
            def __init__(self, host, port, timeout=None):
                raise ConnectionRefusedError("connection refused")

        for app_env in ("production", "staging", ""):
            with self.subTest(app_env=app_env):
                result, printed = self._send_with(Refused, app_env)
                self.assertFalse(result)
                self.assertNotIn("123456", printed)

    def test_timeout_after_connecting_is_a_failed_send(self):
        class SlowSend(FakeSMTP):
            def send_message(self, message):
                raise TimeoutError("timed out")

        result, printed = self._send_with(SlowSend, "local")

        self.assertFalse(result)
        self.assertNotIn("123456", printed)

    def test_unknown_transport_fails_closed(self):
        with (
            patch.object(settings, "EMAIL_TRANSPORT", "carrier-pigeon"),
            patch("app.services.email_service.smtplib.SMTP", FakeSMTP),
        ):
            result = self._send()

        self.assertFalse(result)
        self.assertEqual(FakeSMTP.instances, [])

    def test_default_transport_is_resend(self):
        # Assert the code-level default, not the loaded instance: a developer's
        # .env may legitimately set EMAIL_TRANSPORT=smtp for local Mailpit.
        self.assertEqual(Settings.model_fields["EMAIL_TRANSPORT"].default, "resend")
        self.assertEqual(Settings.model_fields["SMTP_HOST"].default, "localhost")
        self.assertEqual(Settings.model_fields["SMTP_PORT"].default, 1025)


class ResendOffTheLoopTests(unittest.TestCase):
    def test_the_blocking_client_runs_in_another_thread(self):
        import asyncio
        import threading
        from unittest.mock import patch

        import resend

        from app.services.email_service import EmailService

        seen = []

        def send(params):
            seen.append(threading.current_thread())
            return {"id": "x"}

        service = EmailService()
        service.api_key, service.sender_email = "key", "from@example.com"
        with patch.object(resend.Emails, "send", new=send):
            accepted = asyncio.run(service._send_via_resend("to@example.com", "s", "<p>h</p>", "h"))
        self.assertTrue(accepted)
        self.assertIsNot(seen[0], threading.main_thread())


if __name__ == "__main__":
    unittest.main()
