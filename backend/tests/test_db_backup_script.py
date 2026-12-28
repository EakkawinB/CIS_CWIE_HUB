"""Unit checks for the backup script's URL normalization."""

import unittest

from scripts.db_backup import normalize_database_url


class DatabaseUrlNormalizationTests(unittest.TestCase):
    def test_plain_postgresql_url_is_unchanged(self):
        url = (
            "postgresql://user:p%40ss@db.example.test:5432/cwie"
            "?sslmode=require"
        )
        self.assertEqual(normalize_database_url(url), url)

    def test_sqlalchemy_psycopg_driver_is_stripped(self):
        url = (
            "postgresql+psycopg://user:p%40ss@db.example.test:5432/cwie"
            "?sslmode=require&application_name=cwie"
        )
        self.assertEqual(
            normalize_database_url(url),
            "postgresql://user:p%40ss@db.example.test:5432/cwie"
            "?sslmode=require&application_name=cwie",
        )

    def test_other_sqlalchemy_postgres_drivers_are_stripped(self):
        self.assertEqual(
            normalize_database_url(
                "postgresql+asyncpg://u:p@localhost/cwie"
            ),
            "postgresql://u:p@localhost/cwie",
        )
        self.assertEqual(
            normalize_database_url(
                "postgres+psycopg2://u:p@localhost/cwie"
            ),
            "postgres://u:p@localhost/cwie",
        )

    def test_non_postgres_scheme_is_not_rewritten(self):
        url = "mysql+mysqldb://u:p@localhost/cwie"
        self.assertEqual(normalize_database_url(url), url)

    def test_dsn_without_scheme_is_unchanged(self):
        dsn = "host=localhost dbname=cwie user=postgres"
        self.assertEqual(normalize_database_url(dsn), dsn)


if __name__ == "__main__":
    unittest.main()
