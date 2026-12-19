# PTLens API Reference (Phase 1)

Interactive documentation is served automatically via `drf-spectacular`:

- **Swagger UI:** `/api/docs/`
- **ReDoc:** `/api/redoc/`
- **OpenAPI 3 Schema (YAML/JSON):** `/api/schema/`

## Implemented Endpoints

### System
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health/` | Public | Liveness & readiness check for PostgreSQL and Redis |

### Authentication & Profile
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/register/` | Public (throttled) | Registers a `CANDIDATE` user, profile, consents & sends verification email |
| `POST` | `/api/v1/auth/login/` | Public (throttled) | Issues short-lived access JWT + HttpOnly refresh cookie |
| `POST` | `/api/v1/auth/logout/` | Public | Blacklists refresh token & clears cookie |
| `POST` | `/api/v1/auth/token/refresh/` | Cookie / Body | Rotates refresh token and issues new access JWT |
| `GET` | `/api/v1/auth/me/` | Authenticated | Current user, profile, candidate profile, roles & permissions |
| `PATCH` | `/api/v1/auth/profile/` | Authenticated | Update profile and optional candidate onboarding fields |
| `POST` | `/api/v1/auth/password/change/` | Authenticated (throttled) | Change password |
| `POST` | `/api/v1/auth/password/forgot/` | Public (throttled) | Dispatch single-use reset link (anti-enumeration response) |
| `POST` | `/api/v1/auth/password/reset/` | Public (throttled) | Complete password reset using token |
| `POST` | `/api/v1/auth/email/verify/` | Public | Verify account email via single-use token |
| `POST` | `/api/v1/auth/email/resend-verification/` | Authenticated (throttled) | Resend verification email |

### RBAC Administration & Audit
| Method | Endpoint | Allowed Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/admin/roles/` | `ADMINISTRATOR` | List system roles and permissions |
| `GET` | `/api/v1/admin/users/` | `ADMINISTRATOR`, `SUPPORT` | List user accounts without credentials |
| `POST` | `/api/v1/admin/users/{user_id}/roles/` | `ADMINISTRATOR` | Assign a role (audit logged) |
| `DELETE` | `/api/v1/admin/users/{user_id}/roles/{role_code}/` | `ADMINISTRATOR` | Revoke a role (blocks self-demotion, audit logged) |
| `GET` | `/api/v1/admin/config/` | `ADMINISTRATOR` | Restricted platform configuration |
| `GET` | `/api/v1/admin/content/workspace-status/` | `ADMINISTRATOR`, `CONTENT_EDITOR`, `REVIEWER` | Editorial RBAC boundary check |
| `GET` | `/api/v1/audit-logs/` | `ADMINISTRATOR` | Read-only immutable audit logs |

### Assessment Event Capture (Proof of Concept)
| Method | Endpoint | Allowed Roles | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/assessment-events/` | Authenticated | Ingest append-only event (`201 Created`, or `409 Conflict` on duplicate `client_event_id`) |
| `GET` | `/api/v1/assessment-events/` | Authenticated | List own events (or filter by `user_id` for `ADMINISTRATOR`/`SUPPORT`) |
| `GET` | `/api/v1/assessment-events/{event_id}/` | Owner / Admin / Support | Retrieve a single event |
