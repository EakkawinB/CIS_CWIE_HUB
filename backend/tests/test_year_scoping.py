"""Year-scoping contract for student and mentor records.

These tests are offline: settings are stubbed so no .env or database access is
needed. They pin the schema decisions that the rest of the backend relies on:

* students and mentors are unique per person *per academic year*;
* staff / admin / advisor stay master data (no academic_year_id);
* lookups order the current academic year first.

Run with:
    python -m unittest tests.test_year_scoping -v
"""

import sys
import types
import unittest
from types import SimpleNamespace

from sqlalchemy import UniqueConstraint
from sqlalchemy.dialects import postgresql
from sqlalchemy.orm import Session

# Keep the test offline: importing app.database must not load the real .env.
fake_config = types.ModuleType("app.config")
fake_config.settings = SimpleNamespace(
    SECRET_KEY="test-secret-key",
    ALGORITHM="HS256",
    ACCESS_TOKEN_EXPIRE_MINUTES=30,
    DATABASE_URL="sqlite://",
)
sys.modules.setdefault("app.config", fake_config)

from app.core.academic_year import order_by_current_academic_year
from app.models.academic_year import AcademicYear
from app.models.advisor import Advisor
from app.models.mentor import Mentor
from app.models.staff import Staff
from app.models.student import Student


def _unique_constraints(model):
    return {
        constraint.name
        for constraint in model.__table__.constraints
        if isinstance(constraint, UniqueConstraint)
    }


class YearScopingSchemaTests(unittest.TestCase):
    def test_student_is_unique_per_code_and_year(self):
        self.assertIn(
            "uq_students_student_id_academic_year",
            _unique_constraints(Student),
        )
        self.assertIn(
            "uq_students_user_id_academic_year",
            _unique_constraints(Student),
        )

    def test_student_person_columns_are_not_globally_unique(self):
        for column_name in ("student_id", "user_id", "email"):
            column = Student.__table__.columns[column_name]
            self.assertFalse(
                column.unique,
                f"students.{column_name} must not be globally unique",
            )

    def test_student_has_academic_year_foreign_key(self):
        foreign_keys = {
            fk.target_fullname
            for fk in Student.__table__.columns["academic_year_id"].foreign_keys
        }
        self.assertEqual(foreign_keys, {"academic_years.year_id"})

    def test_mentor_is_unique_per_user_and_year(self):
        self.assertIn(
            "uq_mentors_user_id_academic_year",
            _unique_constraints(Mentor),
        )
        self.assertFalse(Mentor.__table__.columns["user_id"].unique)
        self.assertEqual(
            {
                fk.target_fullname
                for fk in Mentor.__table__.columns["academic_year_id"].foreign_keys
            },
            {"academic_years.year_id"},
        )

    def test_master_data_has_no_academic_year_scope(self):
        for model in (Staff, Advisor):
            self.assertNotIn(
                "academic_year_id",
                model.__table__.columns,
                f"{model.__name__} must stay master data",
            )

    def test_only_one_current_academic_year(self):
        indexes = {
            index.name: index for index in AcademicYear.__table__.indexes
        }
        index = indexes["uq_academic_years_one_current"]
        self.assertTrue(index.unique)
        where = index.dialect_options["postgresql"]["where"]
        self.assertEqual(str(where), "is_current")


class YearOrderingTests(unittest.TestCase):
    def test_current_year_is_ordered_first(self):
        statement = order_by_current_academic_year(
            Session().query(Student), Student
        ).statement
        sql = str(statement.compile(dialect=postgresql.dialect()))
        self.assertIn("LEFT OUTER JOIN academic_years", sql)
        self.assertIn("academic_years.is_current DESC NULLS LAST", sql)
        self.assertIn("academic_years.year_be DESC NULLS LAST", sql)

    def test_mentor_lookup_uses_the_same_ordering(self):
        statement = order_by_current_academic_year(
            Session().query(Mentor), Mentor
        ).statement
        sql = str(statement.compile(dialect=postgresql.dialect()))
        self.assertIn("academic_years.is_current DESC NULLS LAST", sql)


if __name__ == "__main__":
    unittest.main()
