# Autosave, Recovery & Concurrency Design

- **Frontend Save States:** `saved`, `saving`, `offline`, `pending`, `reconnecting`, `failed`.
- **Optimistic Concurrency:** Every `POST /api/v1/attempts/<id>/responses/` carries `expected_revision`. Stale tabs receive `409 revision_conflict` with authoritative server state so newer answers are never silently overwritten.
- **Offline Queue:** When `navigator.onLine` is false or transient errors occur, pending writes are stored per-attempt (`ptlens_pending_<attemptId>`) and flushed atomically via `POST /api/v1/attempts/<id>/sync/` on reconnect.
- **Idempotency:** Duplicate `client_event_id` values return `duplicate: true` without creating duplicate revisions or events.
- **Tab Heartbeat:** `POST /api/v1/attempts/<id>/heartbeat/` checks `active_session_id` every 30s and warns if another tab is active.
