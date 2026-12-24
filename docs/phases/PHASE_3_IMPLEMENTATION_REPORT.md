# PTLens Phase 3 Implementation Report

**Module:** Candidate Experience, Assessment Delivery & Raw Telemetry Engine  
**Date:** 2026-12-23  
**Status:** **PARTIALLY COMPLETE** *(All Phase 3 backend models, migrations, APIs, frontend candidate portal, distraction-free assessment player, telemetry engine, and Scenarios A–G automated tests are implemented; final live PostgreSQL migration execution awaits local `ptlens-db` password alignment.)*

## Implemented Components
- **Backend (`backend/apps/attempts/`):**
  - `models.py`: `AssessmentAttempt`, `AttemptResponse`, `AttemptResponseRevision`, `AttemptSession`, `AttemptStateHistory` (UUID PKs, UTC timestamps, append-only history, DB uniqueness & indexes).
  - `services.py`: `check_assessment_eligibility()` (M5-ready abstraction), `start_or_resume_attempt()` (idempotent/transaction-safe), `enforce_deadline_if_expired()` (server-authoritative UTC timer), `save_attempt_response()` (option validation + optimistic concurrency `409`), `submit_attempt()` (idempotent finalization), `record_telemetry_event()`.
  - `tasks.py`: `finalize_expired_attempts_task` scheduled in Celery Beat (`60s`).
  - `views.py` / `urls.py`: Full `/api/v1/candidate/*`, `/api/v1/attempts/*`, and `/api/v1/admin/attempts/<id>/diagnostics/` API surface.
  - Extended `AssessmentEvent.EventType` with all lifecycle, session activity, and recovery event types.
  - Migrations: `apps/attempts/migrations/0001_initial.py`, `apps/assessment_events/migrations/0003_alter_assessmentevent_event_type.py`.
- **Frontend (`frontend/src/features/candidate/`):**
  - `CandidateDashboardPage.tsx` (real API, Start/Resume, attempt overview).
  - `AssessmentInstructionsPage.tsx` (instructions, readiness check, Start/Resume).
  - `AssessmentPlayerPage.tsx` (server-authoritative timer, autosave, offline queue + reconnect sync, flag/unflag, question palette, stale-tab detection, visibility telemetry, review & submit modal).
  - `AttemptHistoryPage.tsx` (safe candidate attempt history).
  - Routes wired in `AppRouter.tsx` with lazy code splitting.
