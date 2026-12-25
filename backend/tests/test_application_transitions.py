"""Which status each action may start from (R7, R32), written from the rules."""

import unittest
from types import SimpleNamespace

from fastapi import HTTPException

from app.models.application import APPLICATION_STATUSES, OPEN_APPLICATION_STATUSES
from app.services import application_service

# new status -> the only statuses it may be reached from by an action
EXPECTED = {
    "interview_passed": {"pending_review"},
    "interview_rejected": {"pending_review"},
    "placement_offered": {"interview_passed"},
    "placement_rejected": {"interview_passed", "placement_offered"},
    "declined": {"interview_passed", "placement_offered"},
    "withdrawn": {"pending_review"},
}


class ApplicationTransitionTests(unittest.TestCase):
    def test_the_eight_statuses(self):
        self.assertEqual(
            set(APPLICATION_STATUSES),
            {"pending_review", "interview_passed", "interview_rejected", "placement_offered",
             "placement_rejected", "confirmed", "declined", "withdrawn"},
        )
        self.assertEqual(
            set(OPEN_APPLICATION_STATUSES), {"pending_review", "interview_passed", "placement_offered"}
        )

    def test_every_move_starts_only_where_the_rules_allow(self):
        for new_status, allowed in EXPECTED.items():
            for current in APPLICATION_STATUSES:
                with self.subTest(current=current, new=new_status):
                    application = SimpleNamespace(status=current)
                    if current in allowed:
                        application_service._move(application, new_status)
                        self.assertEqual(application.status, new_status)
                    else:
                        with self.assertRaises(HTTPException) as raised:
                            application_service._move(application, new_status)
                        self.assertEqual(raised.exception.status_code, 409)
                        self.assertEqual(application.status, current)


if __name__ == "__main__":
    unittest.main()
