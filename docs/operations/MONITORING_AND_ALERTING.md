# PTLens Monitoring and Alerting Guide

## Recommended Stack
- **Application Errors:** Sentry SDK (backend Django + frontend React) with `send_default_pii=False` so passwords, JWTs, and candidate emails are excluded.
- **Uptime & Health:** Monitor `GET /api/v1/health/` (verifies live PostgreSQL + Redis readiness) every 60s via Uptime Kuma or cloud uptime check.
- **Infrastructure:** Alert on CPU > 85%, RAM > 85%, Disk > 80%, container restart loops, SSL expiry < 14 days, and Celery Beat/Worker disconnects.
- **Business Alerts:** Alert on failed webhook signatures, `PaymentOrder` stuck in `PENDING`, `ScoringCalculation.status == FAILED`, and repeated email task retries.

**Status:** External Sentry DSN and Uptime Kuma host credentials are **NOT CONFIGURED** in this workspace.
