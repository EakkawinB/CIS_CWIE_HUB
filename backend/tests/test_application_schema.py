import unittest
from datetime import datetime, timezone
from uuid import uuid4

from pydantic import ValidationError

from app.schemas.application import (
    ApplicationCreate,
    InterviewScheduleRequest,
)


class ApplicationSchemaTests(unittest.TestCase):
    def test_application_rejects_extra_fields(self):
        with self.assertRaises(ValidationError):
            ApplicationCreate(position_id=uuid4(), student_id=1)

    def test_interview_requires_timezone(self):
        with self.assertRaises(ValidationError):
            InterviewScheduleRequest(interview_at=datetime(2027, 1, 10, 9, 0), interview_location="Main office")

    def test_interview_requires_a_place_or_link(self):
        for location in ("   ", "x" * 501):
            with self.subTest(length=len(location)), self.assertRaises(ValidationError):
                InterviewScheduleRequest(
                    interview_at=datetime(2027, 1, 10, 9, 0, tzinfo=timezone.utc), interview_location=location
                )

    def test_interview_place_is_trimmed(self):
        request = InterviewScheduleRequest(
            interview_at=datetime(2027, 1, 10, 9, 0, tzinfo=timezone.utc), interview_location="  Main office  "
        )
        self.assertEqual(request.interview_location, "Main office")


if __name__ == "__main__":
    unittest.main()
