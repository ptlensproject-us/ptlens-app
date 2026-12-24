# PTLens Database Schema Summary

All domain models use **UUID primary keys** and **UTC timestamps** (`created_at`, `updated_at`).

| App | Table | Key Columns & Constraints |
| --- | --- | --- |
| `accounts` | `users` | UUID PK, unique `email`, `is_active`, `is_email_verified`, `is_suspended`, `suspended_at`, `suspension_reason` |
| `accounts` | `user_profiles` | OneToOne `user`, `first_name`, `last_name`, `display_name`, `timezone`, `locale` |
| `accounts` | `user_consents` | FK `user`, `consent_type`, `version`, `accepted_at`, `ip_address`, `user_agent`; unique `(user, consent_type, version)` |
| `accounts` | `email_verification_tokens`, `password_reset_tokens` | Hashed single-use `token_hash`, `expires_at`, `used_at` |
| `candidates` | `candidate_profiles` | OneToOne `user`, `target_exam_name`, `target_exam_date`, `cohort_label`, `onboarding_completed` |
| `roles` | `roles`, `permissions`, `role_permissions`, `user_roles` | 5 system roles, 22 granular permissions, unique `(user, role)` |
| `audit` | `audit_logs` | Append-only (`save`/`delete` guarded), `actor`, `action`, `entity_type`, `entity_id`, `reason`, `metadata` |
| `assessment_events` | `assessment_events` | Append-only, unique `(user, client_event_id)`, indexed `(attempt_id, sequence_number)` |
| `taxonomy` | `tag_dimensions`, `tag_values`, `question_tag_mappings` | Configurable dimensions (`SINGLE`/`MULTIPLE`), hierarchical `parent` FK on values |
| `questions` | `questions`, `question_versions`, `question_options`, `question_assets`, `question_review_comments`, `question_import_jobs` | Immutable locked `QuestionVersion`, unique `(question, version_number)` |
| `assessments` | `assessments`, `assessment_versions`, `assessment_items` | Immutable locked `AssessmentVersion`, exact `QuestionVersion` FK references |
| `notifications` | `notifications` | FK `recipient`, `category`, `title`, `message`, `link`, `is_read`, `read_at`; index `(recipient, is_read, created_at)` |
