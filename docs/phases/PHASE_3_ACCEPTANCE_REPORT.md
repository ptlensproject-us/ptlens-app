# PTLens Phase 3 Acceptance Report

| Criterion | Status | Evidence |
| --- | --- | --- |
| Candidate dashboard uses real APIs | PASS | `GET /api/v1/candidate/dashboard/`, `CandidateDashboardPage.tsx` |
| Assessment instructions & start are secure | PASS | `GET /api/v1/candidate/assessments/<id>/instructions/`, `POST /api/v1/attempts/start/` |
| Attempts bind to immutable published versions | PASS | `AssessmentAttempt.assessment_version` FK (`on_delete=PROTECT`) |
| Distraction-free player & question navigation | PASS | `AssessmentPlayerPage.tsx` |
| Answer revision history preserved | PASS | Scenario B (`AttemptResponseRevision` + `ANSWER_SELECTED`/`ANSWER_CHANGED`) |
| Flag/unflag transition history | PASS | `QUESTION_FLAGGED` / `QUESTION_UNFLAGGED` events |
| Autosave + offline queue + reconnect sync | PASS | `/responses/`, `/sync/`, `localStorage` queue |
| Server-authoritative timer & timeout | PASS | Scenario E (`deadline_at` enforced on read/write/submit + Celery Beat task) |
| Controlled resume & duplicate prevention | PASS | Scenario C (`start_or_resume_attempt`) |
| Multi-tab / optimistic concurrency conflict | PASS | Scenario F (`409 revision_conflict`) |
| Idempotent telemetry batch ingestion | PASS | Scenario D (`created` / `duplicates` per event) |
| Submission & post-submit lock | PASS | Scenario A (`409` on late modification) |
| IDOR & answer-key protection | PASS | Scenario G (`is_correct` never serialized; 404 for other candidates) |
| Support diagnostics endpoint | PASS | `GET /api/v1/admin/attempts/<id>/diagnostics/` |
| Live PostgreSQL migration run | BLOCKED (local env) | Align `POSTGRES_PASSWORD` with `ptlens-db` volume and rebuild Celery image for `openpyxl` |
