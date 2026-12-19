# PTLens Architecture Overview (Phase 1)

PTLens uses a **modular monolith** architecture to keep domain boundaries crisp while avoiding premature microservice overhead.

## System Diagram

```mermaid
flowchart LR
    Browser["Web Browser (React 19 + TS)"] --> Nginx["Nginx Reverse Proxy (:80)"]
    Nginx --> Frontend["Vite / Static SPA (:5173)"]
    Nginx --> Backend["Django + DRF API (:8000)"]
    Backend --> PG[("PostgreSQL 16")]
    Backend --> Redis[("Redis 7")]
    Backend --> Worker["Celery Worker"]
    Beat["Celery Beat"] --> Redis
    Redis --> Worker
    Worker --> PG
```

## Authentication & Security Strategy

- **Custom User Model:** UUID primary key (`id`), email-based login (`USERNAME_FIELD = "email"`), secure Argon2/PBKDF2 password hashing via Django auth, explicit `is_email_verified` and `is_suspended` flags.
- **Token Storage:**
  - Short-lived **JWT access token** (15 min default) returned in JSON and held strictly **in JavaScript memory** on the frontend (`services/api.ts`). Never stored in `localStorage`.
  - **JWT refresh token** (7 days default) stored in an **HttpOnly, SameSite=Lax** cookie scoped to `/api/v1/auth/`, rotated and blacklisted on every refresh/logout.
- **Rate Limiting:** DRF scoped throttles protect login, registration, password reset/change, and verification resend endpoints.
- **Server-Side RBAC:** Reusable DRF permission classes (`IsAdministrator`, `IsAdminOrSupport`, `IsEditorialStaff`, `HasPermissionCode`) enforce access boundaries on every endpoint. Public registration always assigns `CANDIDATE` only.
- **Append-Only Telemetry & Audit Trails:** Both `AuditLog` and `AssessmentEvent` reject modifications and deletions at the model layer.
