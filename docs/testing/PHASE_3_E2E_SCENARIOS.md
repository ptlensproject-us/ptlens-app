# Phase 3 E2E Acceptance Scenarios

Automated in [test_phase3_attempts_and_telemetry.py](file:///d:/ptlens/backend/tests/test_phase3_attempts_and_telemetry.py).

- **Scenario A — Normal Assessment:** Login → Dashboard → Instructions → Start → Answer + Flag → Submit → Repeat Submit (idempotent) → Late write blocked (`409`).
- **Scenario B — Answer Changes:** Select `B` → `D` → `C`. Verified current response is `["C"]`, 3 immutable `AttemptResponseRevision` rows exist, and events are `[ANSWER_SELECTED, ANSWER_CHANGED, ANSWER_CHANGED]`.
- **Scenario C — Browser Recovery / Resume:** Calling `/attempts/start/` twice returns the existing `IN_PROGRESS` attempt (`resumed: true`) with no duplicate attempt row.
- **Scenario D — Network Interruption & Sync:** Duplicate `client_event_id` in batch yields `created: 1, duplicates: 1`; `/sync/` persists queued responses & reconnect events atomically.
- **Scenario E — Timeout Enforcement:** Elapsed `deadline_at` transitions attempt to `TIMED_OUT` and rejects further response saves (`409`).
- **Scenario F — Multiple Tabs:** Stale `expected_revision` returns `409 revision_conflict` while keeping the newer response intact.
- **Scenario G — Security & Support Diagnostics:** Cross-candidate access returns `404`; invalid option key returns `400`; answer keys (`is_correct`) are omitted from every candidate endpoint; Support can read `/admin/attempts/<id>/diagnostics/` while Candidate gets `403`.
