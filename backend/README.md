# Garage API — development foundation

This is a separate FastAPI development service. It does not yet serve customer or truck data, implement authentication or connect to the frontend.

## Render setup

Create a new Web Service from Ryandeboss/Rig-Repair-Garage.

- Name: rig-repair-garage-api
- Branch: main
- Root directory: backend
- Runtime: Python
- Build command: pip install -r requirements.txt && python -m unittest -v
- Start command: uvicorn app.main:app --host 0.0.0.0 --port $PORT
- Health check path: /health
- Region: US East if available; select your preferred instance plan.

Initially DATABASE_URL can be omitted. /health works without it.

## Supabase connection

Use only project rtdpovmkgalhictlrkxy (My Rig Garage). In its dashboard choose Connect > Session pooler. Copy the connection URI, replace the database password placeholder with the actual URL-encoded database password, and set it in the Render service's secret environment variable DATABASE_URL. Do not paste this value into chat or GitHub, or put it in any VITE_ variable. The code accepts only the Garage project's US East session pooler and enforces encrypted TLS transport (sslmode=require). Full certificate verification and a least-privilege database role are outstanding before real data is handled.

## Local development

From backend with Python 3.12 or newer:
```sh
python -m venv .venv
# Activate your environment, then:
pip install -r requirements.txt
python -m unittest -v
uvicorn app.main:app --reload
```

The example .env file documents variable names; it is not automatically loaded. Export DATABASE_URL in your shell when testing the database.

## Verify deployment

- /health: HTTP 200, service status ok.
- /health/db: HTTP 200 only when a real SELECT 1 succeeds; otherwise HTTP 503 with a generic error. This is a development diagnostic; do not poll it continuously or use it as the platform liveness check.
- /docs: interactive API documentation.

No tables or data are created by these endpoints. No CORS policy is enabled yet; configure explicit Garage frontend origins when implementing browser calls. Before adding customer-facing endpoints, implement authentication, least-privilege database credentials, authorization, migrations, and access-control tests.

The frontend remains a mock-data prototype. No production RRC infrastructure should be used.
