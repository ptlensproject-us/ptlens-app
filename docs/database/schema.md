# PTLens Database Schema & Domain Roadmap

PostgreSQL 16 is the primary relational database. All core entities use **UUID primary keys** and UTC timestamps.

## Phase 1 Implemented Entities

```mermaid
erDiagram
    USERS ||--o| USER_PROFILES : "has"
    USERS ||--o| CANDIDATE_PROFILES : "has"
    USERS ||--o{ USER_CONSENTS : "accepts"
    USERS ||--o{ USER_ROLES : "assigned"
    ROLES ||--o{ USER_ROLES : "grants"
    ROLES ||--o{ ROLE_PERMISSIONS : "includes"
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : "mapped"
    USERS ||--o{ EMAIL_VERIFICATION_TOKENS : "verifies"
    USERS ||--o{ PASSWORD_RESET_TOKENS : "resets"
    USERS ||--o{ AUDIT_LOGS : "acts_in"
    USERS ||--o{ ASSESSMENT_EVENTS : "emits"

    USERS {
        uuid id PK
        string email UK
        boolean is_active
        boolean is_email_verified
        boolean is_suspended
        datetime last_login
        datetime created_at
    }
    ROLES {
        uuid id PK
        string code UK
        string name
        boolean is_system
    }
    PERMISSIONS {
        uuid id PK
        string code UK
        string category
    }
    ASSESSMENT_EVENTS {
        uuid id PK
        uuid user_id FK
        uuid attempt_id
        string event_type
        uuid question_id
        jsonb payload
        string client_event_id
        datetime client_timestamp
        datetime server_received_at
        int sequence_number
    }
    AUDIT_LOGS {
        uuid id PK
        uuid actor_id FK
        string action
        string entity_type
        string entity_id
        inet ip_address
        jsonb metadata
        datetime created_at
    }
```

### Phase 1 Database Tables

| Table | App | Purpose |
| --- | --- | --- |
| `users` | `accounts` | Custom UUID user model with email login, verification & suspension flags |
| `user_profiles` | `accounts` | Personal profile attributes separated from auth credentials |
| `user_consents` | `accounts` | Immutable log of Terms of Service and Privacy Policy consent versions |
| `email_verification_tokens` | `accounts` | SHA-256 hashed single-use email verification tokens |
| `password_reset_tokens` | `accounts` | SHA-256 hashed single-use password reset tokens |
| `candidate_profiles` | `candidates` | Progressive onboarding foundation for candidate exam targets |
| `roles` | `roles` | Five canonical system roles (`ADMINISTRATOR`, `CONTENT_EDITOR`, `REVIEWER`, `SUPPORT`, `CANDIDATE`) |
| `permissions` | `roles` | Granular capability definitions |
| `role_permissions` | `roles` | Role-to-permission join table |
| `user_roles` | `roles` | Separate user role assignment history (`assigned_by`, `assigned_at`) |
| `audit_logs` | `audit` | Append-only security & administrative audit log |
| `assessment_events` | `assessment_events` | Append-only telemetry PoC with unique `(user_id, client_event_id)` idempotency constraint |

## Planned Future-Ready Domains (Not Implemented in Phase 1)

The schema is normalized and keyed by UUIDs so the following future modules attach cleanly without breaking Phase 1 tables:

- **Questions & Question Versions:** `questions`, `question_versions` (immutable published snapshots, stem, rationale, clinical vignette metadata, workflow status)
- **Question Options:** `question_options` (per-version answer choices, correctness flag, distractor metadata)
- **Tag Dimensions & Tag Values:** `tag_dimensions` (e.g., body system, content area, difficulty), `tag_values`, `question_version_tags`
- **Assessments & Assessment Versions:** `assessments`, `assessment_versions` (timed rules, blueprints, published item ordering)
- **Assessment Attempts:** `assessment_attempts` (links `users.id`, `assessment_version_id`, lifecycle timestamps, resume state; connects directly to `assessment_events.attempt_id`)
- **Responses & Response History:** `attempt_responses`, `attempt_response_history` (derived/synchronized from raw append-only events)
- **Scores & Derived Features:** `attempt_scores`, `derived_diagnostic_features`
- **Diagnostic Rule Versions:** `diagnostic_rule_versions` (versioned rule configurations, restricted to Administrator access)
- **Reports & Report Snapshots:** `diagnostic_reports`, `report_snapshots` (immutable generated reports per attempt)
- **Products & Entitlements:** `products`, `user_entitlements`
- **Payments & Webhook Events:** `payments`, `payment_webhook_events` (idempotent webhook processing)
