# PTLens Commercial MVP — Master Codebase Audit

**Audit Date:** 2026-12-23  
**Repository:** `d:\ptlens`  
**Stack:** Django 5.1.7, DRF 3.15.2, PostgreSQL 16, Redis 7, Celery 5.4.0, SimpleJWT 5.5.0, drf-spectacular 0.28.0, React 19, TypeScript 5.8, Vite 6, React Router 7, Recharts.

## 1. Architecture Summary
PTLens is implemented as a modular monolith:
- **Backend (`backend/apps/*`):** `common`, `accounts`, `roles`, `candidates`, `audit`, `assessment_events`, `taxonomy`, `questions`, `assessments`, `notifications`.
- **Frontend (`frontend/src/*`):** Feature-sliced architecture (`authentication`, `administration`, `content`, `profile`) with centralized design tokens (`src/styles/{tokens,typography,globals}.css`), lazy-loaded React Router routes, in-memory JWT access token, and HttpOnly refresh cookie handling.
- **Infrastructure:** `docker-compose.yml` defines `db` (Postgres 16), `redis` (Redis 7), `backend`, `celery_worker`, `celery_beat`, `frontend`, and `nginx`. CI lives in `.github/workflows/ci.yml` (`main`, `master`, `develop`).

## 2. Phase 1 Findings
| Area | Status | Evidence / Blockers |
| --- | --- | --- |
| Modular Architecture | PASS | Clean app separation, UUID PKs, UTC timestamps, `/api/v1/` versioning. |
| Authentication & JWT | PASS | Registration, login, refresh rotation/blacklist, HttpOnly cookie, email verify, password reset, throttling. Verified in `tests/test_auth.py` (8 passed). |
| RBAC (5 roles, 22 perms) | PASS | `ADMINISTRATOR`, `CONTENT_EDITOR`, `REVIEWER`, `SUPPORT`, `CANDIDATE` seeded via `seed_roles`. Verified in `tests/test_rbac_and_db.py` (8 passed). |
| Candidate & Consent Foundation | PASS | `UserProfile`, `CandidateProfile`, immutable `UserConsent` with version/IP/UA. |
| Audit Logging | PASS | Append-only `AuditLog` blocking updates/deletes; restricted to `ADMINISTRATOR`. |
| Assessment Event Ingestion | PASS | Append-only `AssessmentEvent` with `(user, client_event_id)` uniqueness (`409`). Verified in `tests/test_assessment_events.py` (6 passed). |
| PostgreSQL Live Container Auth | **BLOCKED (Local Env)** | Running `ptlens-db` volume rejects current `.env`/Compose password (`password authentication failed for user "postgres"`). Do **not** reset volume. |
| Celery Worker & Beat Containers | **BLOCKED (Stale Image)** | Running containers crash-loop with `ModuleNotFoundError: No module named 'openpyxl'`. `openpyxl==3.1.5` is present in `requirements/base.txt`; requires `docker compose up -d --build backend celery_worker celery_beat`. |
| Staging Deployment | **BLOCKED** | No external staging host credentials or domain configured in workspace. |

## 3. Phase 2 Findings & Gaps Closed
- **Admin Dashboard (Module 1):** Rebuilt with approved PTLens light design system, live PostgreSQL KPIs, Recharts `ActivityChart` (`7d`/`30d`/`90d`), honest unavailable state for `Completed Attempts` and `Attempt Outcomes` (no synthetic diagnostic thresholds), paginated `RecentAttemptsTable`, and permission-aware `QuickActions`.
- **Candidate Management (Module 2):** Previously missing search/filter/pagination/detail/suspend/activate APIs. **Implemented** in `backend/apps/roles/candidate_views.py` and `frontend/src/features/administration/AdminBoundaryPage.tsx`.
- **Question Bank & Duplication (Module 3):** Full CRUD, search, filtering, bulk CSV/XLSX import preview/commit, CSV export, and media uploads. **Added** `POST /api/v1/questions/<id>/duplicate/`.
- **Question Versioning (Module 4):** Immutable `QuestionVersion` enforced in model `save()`/`delete()`. Locked edits automatically fork a new version.
- **Taxonomy (Module 5):** Configurable `TagDimension` & `TagValue` with parent-child hierarchy, selection modes (`SINGLE`/`MULTIPLE`), CSV import/export.
- **Editorial & Review Workflows (Modules 7–9):** `DRAFT -> REVIEW -> APPROVED` and `REVIEW -> DRAFT` (rejection requires comment), immutable `QuestionReviewComment` audit trail.
- **Assessment Builder, Versioning & Preview (Modules 10–12):** Immutable `AssessmentVersion` on publish. **Added** sanitized `GET /api/v1/assessments/<id>/preview/` omitting `is_correct` answer keys and returning validation warnings.
- **Global Search & Persistent Notifications:** Server-side permission-filtered `/api/v1/admin/search/` and database-backed `apps.notifications` (`/api/v1/notifications/`).

## 4. Remaining Scope Boundaries (Future Phases)
- Attempt submission, scoring engine, and proprietary PTLens diagnostic classification thresholds.
- Commercial modules (`Products & Access`, `Transactions`, `Entitlements`).
- Support ticket system and async background export jobs.
