"""Static checks for credential-free Alembic config and proxy trust docs.

These tests do not connect to PostgreSQL or run migrations.
"""

import configparser
import unittest
from pathlib import Path


BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = BACKEND_DIR.parent


class AlembicConfigTests(unittest.TestCase):
    def test_ini_has_no_database_credentials(self):
        parser = configparser.ConfigParser()
        parser.read(BACKEND_DIR / "alembic.ini", encoding="utf-8")
        url = parser.get("alembic", "sqlalchemy.url", fallback="")
        self.assertEqual(url.strip(), "")

        text = (BACKEND_DIR / "alembic.ini").read_text(encoding="utf-8")
        self.assertNotIn("postgresql://", text)
        self.assertNotIn("supabase.com", text)

    def test_env_py_resolves_without_settings(self):
        source = (BACKEND_DIR / "alembic" / "env.py").read_text(
            encoding="utf-8"
        )
        self.assertIn("get_database_url", source)
        self.assertNotIn("from app.config import settings", source)
        self.assertIn("config.set_main_option", source)

        helper = (BACKEND_DIR / "app" / "core" / "db_url.py").read_text(
            encoding="utf-8"
        )
        self.assertIn('os.environ.get("DATABASE_URL")', helper)


class SmokeScriptSafetyTests(unittest.TestCase):
    def test_test_db_masks_database_url(self):
        source = (BACKEND_DIR / "tests" / "test_db.py").read_text(
            encoding="utf-8"
        )
        self.assertIn("credentials hidden", source)
        self.assertNotIn("DATABASE_URL[:50]", source)


class ForwardedIpsConfigTests(unittest.TestCase):
    def test_run_dev_passes_forwarded_allow_ips(self):
        path = REPO_DIR / "run-dev.ps1"
        if not path.exists():
            self.skipTest("run-dev.ps1 is local-only (gitignored)")
        source = path.read_text(encoding="utf-8")
        self.assertIn("--forwarded-allow-ips", source)
        self.assertIn("FORWARDED_ALLOW_IPS", source)

    def test_env_example_documents_forwarded_allow_ips(self):
        text = (BACKEND_DIR / ".env.example").read_text(encoding="utf-8")
        self.assertIn("FORWARDED_ALLOW_IPS=", text)


if __name__ == "__main__":
    unittest.main()
