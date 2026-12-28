"""A send that fails must not tell a caller whether the address has an account."""

import unittest
from unittest.mock import AsyncMock, patch

from app.routers import auth as auth_router
from app.services import otp_service
from tests.session_helpers import Base2b, run

KNOWN = "s1@email.kmutnb.ac.th"
UNKNOWN = "nobody@email.kmutnb.ac.th"


class Sender:
    def __init__(self, result):
        self.result = result
        self.sent = []

    async def send_otp_email(self, email, otp, role):
        self.sent.append((email, otp, role))
        if isinstance(self.result, Exception):
            raise self.result
        return self.result


class OtpDeliveryTests(Base2b):
    def setUp(self):
        super().setUp()
        for target in ("app.core.rate_limit.get_redis", "app.services.otp_service.get_redis"):
            p = patch(target, new=AsyncMock(return_value=self.redis))
            p.start()
            self.addCleanup(p.stop)
        p = patch.object(auth_router, "_lookup_role",
                         side_effect=lambda email, db: ("student", "1") if email == KNOWN else None)
        p.start()
        self.addCleanup(p.stop)

    def request_with(self, sender, email):
        with patch.object(otp_service, "get_email_service", return_value=sender):
            response = self.client.post("/auth/request-otp", json={"email": email})
        body = response.json()
        body.pop("email", None)
        return response.status_code, body

    def stored_code(self, email=KNOWN):
        entry = self.redis.data.get(f"otp:student:{email}")
        return None if entry is None else str(entry[0])

    def test_a_failed_send_answers_like_an_unknown_address(self):
        for result in (False, RuntimeError("provider down")):
            with self.subTest(result=result):
                self.redis.data.clear()
                sender = Sender(result)
                known = self.request_with(sender, KNOWN)
                unknown = self.request_with(sender, UNKNOWN)

                self.assertEqual(known[0], 200)
                self.assertEqual(known, unknown)
                self.assertEqual([item[0] for item in sender.sent], [KNOWN])

    def test_the_code_that_was_not_delivered_is_withdrawn(self):
        self.request_with(Sender(False), KNOWN)
        self.assertIsNone(self.stored_code())

    def test_a_delivered_code_stays_only_as_a_hash(self):
        sender = Sender(True)
        self.request_with(sender, KNOWN)
        self.assertEqual(self.stored_code(), otp_service.hash_otp(sender.sent[0][1]))
        self.assertNotIn(sender.sent[0][1], self.stored_code())

    def test_a_late_failure_leaves_a_newer_code_alone(self):
        run(self.redis.setex(f"otp:student:{KNOWN}", 300, otp_service.hash_otp("654321")))
        with patch.object(otp_service, "get_email_service", return_value=Sender(False)):
            run(otp_service.deliver_otp(KNOWN, "student", "111111"))
        self.assertEqual(self.stored_code(), otp_service.hash_otp("654321"))


if __name__ == "__main__":
    unittest.main()
