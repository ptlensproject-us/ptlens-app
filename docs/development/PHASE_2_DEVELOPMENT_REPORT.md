# PTLens Commercial MVP — Phase 2 Development Report

**Project:** PTLens Commercial MVP  
**Development Company:** Nextora Creations  
**Report Date:** 2026-12-21  
**Budget Context:** Total approved project budget ₹1,75,000  
**Phase Objective:** Admin Dashboard, Question Bank, Immutable Question Versioning, Dynamic Multidimensional Tagging, Content Review Workflow, Bulk CSV/Excel Import & Export, and Assessment Builder with Immutable Published Versions.

---

## 1. Phase 2 Requirements Status Summary

| Requirement | Status | Implementation Evidence |
| --- | --- | --- |
| Real-data Admin Dashboard | **COMPLETED** | `GET /api/v1/assessments/dashboard-stats/` + `AdminDashboardPage.tsx` |
| Question Bank CRUD + search/filter/sort/paginate | **COMPLETED** | `backend/apps/questions/*` + `QuestionBankPage.tsx` |
| Immutable Question Versioning | **COMPLETED** | `QuestionVersion.is_locked` guard + automatic v(n+1) fork on edit |
| Dynamic Multidimensional Tagging | **COMPLETED** | `TagDimension`, `TagValue` (parent-child), `QuestionTagMapping`, `seed_taxonomy` (neutral sample data) + `TaxonomyPage.tsx` |
| Question Workflow (`DRAFT → REVIEW → APPROVED → RETIRED`) | **COMPLETED** | Server-side transition guards, required-tag checks, mandatory rejection comment, `QuestionReviewComment` history |
| Media attachment upload validation | **COMPLETED** | `POST /api/v1/questions/{id}/assets/` (PNG/JPEG/WebP/PDF, ≤ 5 MB) |
| Bulk CSV & Excel Import/Export | **COMPLETED** | `openpyxl==3.1.5` + stdlib `csv`, downloadable template, preview, row-level errors, transaction-safe commit, import history |
| Assessment Builder & Immutable Published Versions | **COMPLETED** | `Assessment`, `AssessmentVersion`, `AssessmentItem`, publish locks version & enforces `APPROVED` items only + `AssessmentsPage.tsx` |
| Role-based Frontend Experiences | **COMPLETED** | Separate navigation and guards for `ADMINISTRATOR`, `CONTENT_EDITOR`, `REVIEWER`, `SUPPORT`, and `CANDIDATE` |
| Audit Logging for sensitive actions | **COMPLETED** | Every create/version/submit/approve/reject/retire/import/publish records an immutable `AuditLog` |
| Live Staging Deployment | **BLOCKED** | External cloud/hosting credentials and GitHub secrets are not available in this workspace |

---

## 2. Database Tables Added in Phase 2 (`0001_initial.py` migrations)

- **Taxonomy (`apps/taxonomy`):** `tag_dimensions`, `tag_values` (self-referential parent-child FK), `question_tag_mappings`.
- **Questions (`apps/questions`):** `questions`, `question_versions` (immutable once locked), `question_options`, `question_assets`, `question_review_comments`, `question_import_jobs`.
- **Assessments (`apps/assessments`):** `assessments`, `assessment_versions` (immutable once published), `assessment_items` (links exact `question_version_id`).

All new tables use UUID primary keys, explicit foreign keys, uniqueness constraints, and query indexes.

---

## 3. API Endpoints Added in Phase 2

- **Dashboard:** `GET /api/v1/assessments/dashboard-stats/`
- **Taxonomy:** `GET/POST /api/v1/taxonomy/dimensions/`, `GET/PATCH /api/v1/taxonomy/dimensions/{id}/`, `GET/POST /api/v1/taxonomy/values/`, `GET/PATCH /api/v1/taxonomy/values/{id}/`, `GET /api/v1/taxonomy/values/export/`, `POST /api/v1/taxonomy/values/import/`
- **Questions & Workflow:** `GET/POST /api/v1/questions/`, `GET/PATCH /api/v1/questions/{id}/`, `GET /api/v1/questions/{id}/versions/`, `POST /api/v1/questions/{id}/submit-review/`, `POST /api/v1/questions/{id}/approve/`, `POST /api/v1/questions/{id}/reject/`, `POST /api/v1/questions/{id}/retire/`, `POST /api/v1/questions/{id}/assets/`
- **Bulk Import/Export:** `GET /api/v1/questions/import-template/`, `POST /api/v1/questions/import/preview/`, `POST /api/v1/questions/import/commit/`, `GET /api/v1/questions/import-history/`, `GET /api/v1/questions/export/`
- **Assessments:** `GET/POST /api/v1/assessments/`, `GET/PATCH /api/v1/assessments/{id}/`, `POST /api/v1/assessments/{id}/publish/`, `GET /api/v1/assessments/{id}/versions/`

---

## 4. Verification Results

- **Django System Check:** `python manage.py check` → `System check identified no issues (0 silenced).`
- **Database Migrations:** `questions.0001_initial`, `assessments.0001_initial`, `taxonomy.0001_initial` applied cleanly on PostgreSQL 16.
- **Seeding:** `seed_roles` (5 roles, 22 permissions) and `seed_taxonomy` (5 neutral dimensions, 14 values) executed cleanly.
- **Frontend Verification:**
  - `npm run typecheck` (`tsc --noEmit`) → **0 errors**
  - `npm run lint` (`eslint src --max-warnings 0`) → **0 errors, 0 warnings**
  - `npm run build` (`vite build`) → **succeeded** (`dist/index.html`, `241.76 kB` CSS, `518.44 kB` JS)
- **Backend Automated Tests (`pytest` on PostgreSQL 16):** **`26 passed, 0 failed`** (`16.77s`) across Phase 1 & Phase 2 (`test_assessment_events.py`: 6, `test_auth.py`: 8, `test_phase2.py`: 4, `test_rbac_and_db.py`: 8).

---

## 5. Known Limitations & Risks

- **Local vs Docker DB user mismatch:** The existing Docker volume `ptlens_pgdata` was initialized with `ptlens_user`, while local `.env` targets Windows PostgreSQL (`postgres`). In Docker runs, pass `POSTGRES_USER=ptlens_user` / `POSTGRES_PASSWORD=ptlens_local_password` or align `.env` when using a fresh Docker volume.
- **Bundle Size Notice:** Vite noted the main JS bundle is `518.44 kB` minified; route-level code splitting (`React.lazy`) is recommended in Phase 3.
- **Out of Scope for Phase 2:** Candidate-facing timed examination player, autosave/resume engine, scoring engine, diagnostic interpretation rules, payments, and entitlements belong to Phases 3–5.
