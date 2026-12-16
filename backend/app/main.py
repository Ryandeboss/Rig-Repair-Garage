import os
import re
from urllib.parse import unquote, urlsplit

from fastapi import FastAPI, HTTPException

app = FastAPI(title="My Rig Garage API", version="0.1.0")
PROJECT_REF = "rtdpovmkgalhictlrkxy"


def garage_connection_settings(url: str) -> dict:
    """Accept only the Garage project session pooler; ignore URI query options."""
    parsed = urlsplit(url)
    if (
        parsed.scheme not in {"postgres", "postgresql"}
        or not re.fullmatch(r"aws-\d+-us-east-1\.pooler\.supabase\.com", parsed.hostname or "")
        or parsed.port != 5432
        or unquote(parsed.username or "") != f"postgres.{PROJECT_REF}"
        or parsed.path != "/postgres"
        or not parsed.password
        or parsed.fragment
    ):
        raise ValueError("Expected the Garage Supabase session pooler URL")
    return {
        "host": parsed.hostname,
        "port": 5432,
        "user": unquote(parsed.username or ""),
        "password": unquote(parsed.password),
        "dbname": "postgres",
        "sslmode": "require",
        "connect_timeout": 5,
        "autocommit": True,
    }


def check_database(url: str) -> bool:
    settings = garage_connection_settings(url)
    import psycopg

    with psycopg.connect(**settings) as connection:
        with connection.cursor() as cursor:
            cursor.execute("SET statement_timeout = '3000ms'")
            cursor.execute("SELECT 1")
            return cursor.fetchone() == (1,)


@app.get("/")
@app.get("/health")
def health():
    return {"status": "ok", "service": "rig-repair-garage-api"}


@app.get("/health/db")
def database_health():
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise HTTPException(status_code=503, detail="Database not configured")
    try:
        if check_database(url):
            return {"status": "ok", "database": "reachable"}
    except Exception:
        # Never expose connection strings, credentials or driver errors publicly.
        pass
    raise HTTPException(status_code=503, detail="Database unavailable")
