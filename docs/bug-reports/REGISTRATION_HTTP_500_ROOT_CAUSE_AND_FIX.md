# Registration HTTP 500 — Root Cause Analysis & Fix

**Date:** 2026-12-23  
**Endpoint:** `POST /api/v1/auth/register/` (proxied via Vite `localhost:5173/api/v1/auth/register/`)  
**Symptom:** Registration form displayed `"Request failed with status code 500"`.

## 1. Exact Root Cause
The local Docker PostgreSQL volume (`ptlens_pgdata`) was originally initialized with database role **`ptlens_user`** (owning all 35 existing tables). However, `.env` had **`POSTGRES_USER=postgres`**.

Because `postgres` did not exist inside `ptlens-db`:
- `ptlens-backend`'s `entrypoint.sh` repeatedly failed with `FATAL: role "postgres" does not exist` and exited with `"PostgreSQL did not become ready in time."`
- The backend never bound to port `8000`, so every request from `localhost:5173/register` through Vite's proxy returned **HTTP 500**.

## 2. Additional Hardening Fixes Applied
1. **`d:\ptlens\.env` & local `ptlens-db` role sync**: Aligned `POSTGRES_USER=ptlens_user` and synced the local dev password for `ptlens_user` (`ALTER USER ptlens_user WITH PASSWORD ...`) without destroying or resetting any of the 35 existing PostgreSQL tables.
2. **`backend/apps/accounts/views.py`**:
   - Guarded `send_verification_email(user)` inside `try/except` with structured warning logs so a transient SMTP error never returns HTTP 500 after account creation.
   - Added `IntegrityError` handling in `RegisterView.post` so concurrent duplicate-email registrations return a clean `400` response instead of `500`.
3. **`frontend/src/services/api.ts`**: Replaced raw Axios `"Request failed with status code 500"` fallback with user-friendly messages for `5xx` and network errors.
4. **`frontend/src/features/authentication/RegisterPage.tsx`**: Updated post-registration toast to `"Your account has been created successfully. Please verify your email to continue."`

## 3. Live Verification Evidence
- All pending migrations applied cleanly to PostgreSQL 16:
  - `assessment_events.0003_alter_assessmentevent_event_type` — OK
  - `attempts.0001_initial` — OK
  - `commerce.0001_initial` — OK
  - `notifications.0001_initial` — OK
  - `scoring.0001_initial` — OK
  - `scoring.0002_reportsnapshot` — OK
- `GET http://localhost:8000/api/v1/health/` → `{"status":"ok","checks":{"database":"ok","cache":"ok"}}`
- `POST http://localhost:8000/api/v1/auth/register/` → **HTTP 201 Created** (`is_active: true`, `is_email_verified: false`, `roles: ["CANDIDATE"]`).
