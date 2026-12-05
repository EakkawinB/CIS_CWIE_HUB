"""Offline tests for login email matching (auth router).

No real database or network access: ``_user_exists`` is exercised through a
fake SQLAlchemy query chain and ``_normalize_email`` through pure calls.
"""

import unittest
from types import SimpleNamespace

from app.routers.auth import _normalize_email, _user_exists


class FakeQuery:
    """Minimal stand-in for a SQLAlchemy Query chain."""

    def __init__(self, result):
        self._result = result

    def filter(self, *args, **kwargs):
        return self

    def first(self):
        return self._result


class FakeDB:
    def __init__(self, result):
        self._result = result

    def query(self, model):
        return FakeQuery(self._result)


class NormalizeEmailTests(unittest.TestCase):
    def test_strips_whitespace_and_lowercases(self):
        self.assertEqual(
            _normalize_email("  S6504062663290@Email.KMUTNB.ac.th "),
            "s6504062663290@email.kmutnb.ac.th",
        )

    def test_already_normalized_email_is_unchanged(self):
        self.assertEqual(
            _normalize_email("student-b@example.test"),
            "student-b@example.test",
        )

    def test_empty_or_none_yields_empty_string(self):
        self.assertEqual(_normalize_email(""), "")
        self.assertEqual(_normalize_email(None), "")
        self.assertEqual(_normalize_email("   "), "")


class UserExistsTests(unittest.TestCase):
    def test_found_email_returns_true(self):
        db = FakeDB(SimpleNamespace(email="a@b.test"))
        self.assertTrue(_user_exists("a@b.test", db))

    def test_missing_email_returns_false(self):
        db = FakeDB(None)
        self.assertFalse(_user_exists("missing@b.test", db))

    def test_blank_email_returns_false_without_query(self):
        db = FakeDB(SimpleNamespace(email=""))
        self.assertFalse(_user_exists("   ", db))


if __name__ == "__main__":
    unittest.main()
