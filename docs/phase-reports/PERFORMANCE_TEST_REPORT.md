# PTLens Performance Test Report

**Status:** **NOT RUN IN STAGING (BLOCKED)** — No external staging host or load target (k6/Locust concurrency SLA) is configured in this workspace.

## Frontend Bundle Baseline (Measured)
- Initial shell CSS: `252.02 kB` (`34.99 kB` gzip)
- Main JS bundle: `491.25 kB` (`151.27 kB` gzip)
- All dashboard, admin, candidate player, and commerce pages are **code-split via `React.lazy`** (2–18 kB each except Recharts chart chunk on `AdminDashboardPage`).

## Recommended Staging Load Scenarios (Before Launch)
- 50–100 concurrent logins, dashboard loads, assessment starts, autosave writes, submissions, and scoring tasks via Locust or k6 against staging PostgreSQL 16 + Redis.
