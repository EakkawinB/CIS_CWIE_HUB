"""Unit checks for the backup script: URL, restore order and snapshot."""

import gzip
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from scripts import db_backup as backup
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


class SchemaOrderTests(unittest.TestCase):
    """The schema file has to load in one pass, stopping at the first error."""

    def setUp(self):
        column = {"name": "id", "coltype": "integer", "notnull": True, "default": None,
                  "identity": "", "generated": ""}
        sequence = {"seq": "child_id_seq", "data_type": "integer", "start": 1, "min": 1, "max": 99,
                    "increment": 1, "cycle": False, "cache": 1, "owner_table": "child",
                    "owner_column": "id"}
        child = {
            "name": "child", "columns": [column], "row_security": True, "force_row_security": False,
            "constraints": [
                ("f", "child_parent_fkey", "FOREIGN KEY (id) REFERENCES parent(id)"),
                ("p", "child_pkey", "PRIMARY KEY (id)"),
                ("t", "trg_rule", "TRIGGER DEFERRABLE INITIALLY DEFERRED"),
                ("x", "child_overlap", "EXCLUDE USING gist (id WITH =)"),
            ],
            "indexes": ["CREATE INDEX ix_child ON public.child USING btree (id)"],
        }
        parent = {
            "name": "parent", "columns": [column], "row_security": True, "force_row_security": True,
            "constraints": [("p", "parent_pkey", "PRIMARY KEY (id)")], "indexes": [],
        }
        self.sql = backup.assemble_schema(
            sequences=[sequence],
            functions=["CREATE OR REPLACE FUNCTION public.guard() RETURNS trigger;"],
            tables=[child, parent],
            triggers=["CREATE CONSTRAINT TRIGGER trg_rule AFTER INSERT ON public.child;"],
            policies=["CREATE POLICY own ON public.child;"],
            event_triggers=["CREATE EVENT TRIGGER ensure_rls ON ddl_command_end;"],
        )

    def test_a_required_extension_is_created_before_the_tables(self):
        statement = backup.extension_statements("btree_gist", "extensions")
        sql = backup.assemble_schema(sequences=[], functions=[], tables=[
            {"name": "t", "columns": [], "constraints": [], "indexes": [],
             "row_security": False, "force_row_security": False}],
            triggers=[], policies=[], event_triggers=[], extensions=[statement])
        self.assertIn('CREATE SCHEMA IF NOT EXISTS "extensions";', statement)
        self.assertLess(sql.index('CREATE EXTENSION IF NOT EXISTS "btree_gist" WITH SCHEMA "extensions";'),
                        sql.index('CREATE TABLE public."t"'))

    def test_each_statement_comes_after_what_it_needs(self):
        order = [
            "SET check_function_bodies = false;",
            "CREATE SEQUENCE",
            "CREATE OR REPLACE FUNCTION",
            'CREATE TABLE public."child"',
            'CREATE TABLE public."parent"',
            'ADD CONSTRAINT "parent_pkey"',
            "FOREIGN KEY",
            "OWNED BY",
            "CREATE CONSTRAINT TRIGGER",
            "CREATE POLICY",
            "CREATE EVENT TRIGGER",
        ]
        positions = [self.sql.index(text) for text in order]
        self.assertEqual(positions, sorted(positions))
        for before_keys in ('ADD CONSTRAINT "child_pkey"', 'ADD CONSTRAINT "child_overlap"',
                            "CREATE INDEX ix_child"):
            self.assertLess(self.sql.index(before_keys), self.sql.index("FOREIGN KEY"))

    def test_a_constraint_trigger_is_not_added_as_a_constraint(self):
        self.assertNotIn('ADD CONSTRAINT "trg_rule"', self.sql)

    def test_row_level_security_is_switched_on_with_the_table(self):
        enable = self.sql.index('ALTER TABLE public."child" ENABLE ROW LEVEL SECURITY;')
        self.assertLess(self.sql.index('CREATE TABLE public."child"'), enable)
        self.assertLess(enable, self.sql.index('CREATE TABLE public."parent"'))
        self.assertIn('ALTER TABLE public."parent" FORCE ROW LEVEL SECURITY;', self.sql)
        self.assertNotIn('"child" FORCE', self.sql)


class StatementTests(unittest.TestCase):
    def test_policy_keeps_its_kind_command_roles_and_conditions(self):
        self.assertEqual(
            backup.policy_statement("child", "own", "RESTRICTIVE", ["authenticated"], "UPDATE",
                                    "(id = 1)", "(id > 0)"),
            'CREATE POLICY "own" ON public."child" AS RESTRICTIVE FOR UPDATE '
            'TO "authenticated" USING ((id = 1)) WITH CHECK ((id > 0));',
        )

    def test_a_disabled_trigger_stays_disabled(self):
        self.assertEqual(
            backup.trigger_statements("CREATE TRIGGER t ON public.child", "child", "t", "D"),
            ["CREATE TRIGGER t ON public.child;",
             'ALTER TABLE public."child" DISABLE TRIGGER "t";'],
        )

    def test_event_trigger_is_created_only_when_missing(self):
        sql = backup.event_trigger_statement(
            "ensure_rls", "ddl_command_end", ["CREATE TABLE", "SELECT INTO"],
            "public.rls_auto_enable", "O",
        )
        self.assertIn("IF NOT EXISTS (SELECT 1 FROM pg_event_trigger WHERE evtname = 'ensure_rls')", sql)
        self.assertIn(
            'CREATE EVENT TRIGGER "ensure_rls" ON ddl_command_end '
            "WHEN TAG IN ('CREATE TABLE', 'SELECT INTO') "
            "EXECUTE FUNCTION public.rls_auto_enable();",
            sql,
        )


class DataRestoreTests(unittest.TestCase):
    def test_rows_load_with_keys_and_triggers_held_back(self):
        cursor = mock.MagicMock()
        cursor.fetchall.return_value = []
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "data.sql.gz"
            backup.dump_data(cursor, path)
            with gzip.open(path, "rt", encoding="utf-8") as fh:
                sql = fh.read()
        self.assertIn("BEGIN;\nSET LOCAL session_replication_role = replica;\n", sql)

    def test_every_table_is_read_from_the_same_snapshot(self):
        with mock.patch.object(backup, "get_database_url", return_value="postgresql://u@localhost/x"), \
                mock.patch.object(backup.psycopg2, "connect") as connect:
            backup.connect()
        connect.return_value.set_session.assert_called_once_with(
            isolation_level="REPEATABLE READ", readonly=True, autocommit=False
        )


if __name__ == "__main__":
    unittest.main()
