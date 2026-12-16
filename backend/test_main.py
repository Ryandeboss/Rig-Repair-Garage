import os
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from app.main import database_health, garage_connection_settings, health

GOOD_URL = "postgresql://postgres.rtdpovmkgalhictlrkxy:fake%40password@aws-0-us-east-1.pooler.supabase.com:5432/postgres"


class HealthTests(unittest.TestCase):
    def test_health(self):
        self.assertEqual(health()["status"], "ok")

    def test_missing_database(self):
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(HTTPException) as error:
                database_health()
            self.assertEqual(error.exception.status_code, 503)

    def test_database_success(self):
        with patch.dict(os.environ, {"DATABASE_URL": GOOD_URL}), patch("app.main.check_database", return_value=True):
            self.assertEqual(database_health()["database"], "reachable")

    def test_database_failure_is_redacted(self):
        with patch.dict(os.environ, {"DATABASE_URL": GOOD_URL}), patch("app.main.check_database", side_effect=RuntimeError("secret")):
            with self.assertRaises(HTTPException) as error:
                database_health()
            self.assertEqual(error.exception.detail, "Database unavailable")

    def test_connection_settings(self):
        settings = garage_connection_settings(GOOD_URL + "?sslmode=disable")
        self.assertEqual(settings["password"], "fake@password")
        self.assertEqual(settings["sslmode"], "require")

    def test_other_project_is_rejected(self):
        with self.assertRaises(ValueError):
            garage_connection_settings(GOOD_URL.replace("rtdpovmkgalhictlrkxy", "slkojirnkqitzlkgwgkm"))

    def test_other_host_and_port_are_rejected(self):
        for url in (GOOD_URL.replace("pooler.supabase.com", "example.com"), GOOD_URL.replace(":5432", ":6543")):
            with self.subTest(url=url), self.assertRaises(ValueError):
                garage_connection_settings(url)


if __name__ == "__main__":
    unittest.main()
