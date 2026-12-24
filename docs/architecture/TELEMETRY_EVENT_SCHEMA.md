# Telemetry Event Schema

Model: `apps.assessment_events.models.AssessmentEvent` (append-only, unique `(user, client_event_id)`).

- **Attempt Lifecycle:** `ATTEMPT_CREATED`, `ATTEMPT_STARTED`, `ATTEMPT_RESUMED`, `ATTEMPT_SUBMITTED`, `ATTEMPT_TIMED_OUT`.
- **Question Interactions:** `QUESTION_VIEWED`, `ANSWER_SELECTED`, `ANSWER_CHANGED`, `QUESTION_FLAGGED`, `QUESTION_UNFLAGGED`.
- **Navigation:** `QUESTION_NAVIGATED`, `QUESTION_REVISITED`.
- **Session Activity:** `SESSION_STARTED`, `SESSION_HEARTBEAT`, `PAGE_VISIBILITY_CHANGED`, `SESSION_INTERRUPTED`, `SESSION_RECONNECTED`.
- **Recovery / Autosave:** `AUTOSAVE_REQUESTED`, `AUTOSAVE_CONFIRMED`, `AUTOSAVE_FAILED`, `SYNC_STARTED`, `SYNC_COMPLETED`.

Every event preserves both `client_timestamp` (untrusted browser clock) and `server_received_at` (authoritative UTC receipt time) plus `sequence_number`.
