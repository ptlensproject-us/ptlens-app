# Phase 3 API Reference (`/api/v1/`)

| Endpoint | Method | Access | Purpose |
| --- | --- | --- | --- |
| `/candidate/dashboard/` | `GET` | Authenticated | Summary KPIs, published assessments with eligibility, recent attempts |
| `/candidate/assessments/` | `GET` | Authenticated | List published assessments |
| `/candidate/assessments/<uuid>/instructions/` | `GET` | Authenticated | Assessment rules, duration, attempts, eligibility |
| `/candidate/assessments/<uuid>/availability/` | `GET` | Authenticated | Check eligibility / resume status |
| `/candidate/attempt-history/` | `GET` | Authenticated | Candidate's own attempt history |
| `/attempts/start/` | `POST` | Authenticated | Transaction-safe start or resume bound to published version |
| `/attempts/<uuid>/` | `GET` | Owner | Attempt summary + authoritative timer |
| `/attempts/<uuid>/questions/` | `GET` | Owner | Candidate-safe question payloads (NO `is_correct`) |
| `/attempts/<uuid>/state/` | `GET` | Owner | Saved responses, flags, revisions, timer |
| `/attempts/<uuid>/responses/` | `POST` | Owner | Autosave with option validation & optimistic concurrency (`409`) |
| `/attempts/<uuid>/events/` | `POST` | Owner | Single/batch idempotent raw telemetry ingestion |
| `/attempts/<uuid>/sync/` | `POST` | Owner | Offline recovery sync (responses + events) |
| `/attempts/<uuid>/submit/` | `POST` | Owner | Idempotent final submission |
| `/attempts/<uuid>/heartbeat/` | `POST` | Owner | Session heartbeat & stale-tab check |
| `/admin/attempts/<uuid>/diagnostics/` | `GET` | Admin / Support | Attempt troubleshooting without DB access |
