# PTLens Demo Assessment Foundation — Repository Audit

## Audit Summary
The existing PTLens modular monolith already implements **all core domain models** required for the Demo Question Bank, Taxonomy, Demo Candidates, Assessments, Telemetry Events, and Derived Scoring. **Zero duplicate models or database migrations are required.**

## Existing Domain Inventory
| Domain | App | Key Models | Status |
| --- | --- | --- | --- |
| Identity & RBAC | `apps.accounts`, `apps.roles` | `User`, `UserProfile`, `UserConsent`, `Role`, `Permission`, `UserRole` | Complete |
| Candidates | `apps.candidates` | `CandidateProfile` (`cohort_label`, `onboarding_completed`) | Complete |
| Taxonomy | `apps.taxonomy` | `TagDimension` (`SINGLE`/`MULTIPLE`, `is_required_for_publish`), `TagValue` (hierarchy, `is_active`), `QuestionTagMapping` | Complete |
| Question Bank | `apps.questions` | `Question`, `QuestionVersion` (`is_locked` immutability), `QuestionOption`, `QuestionAsset`, `QuestionReviewComment`, `QuestionImportJob` | Complete |
| Assessments | `apps.assessments` | `Assessment`, `AssessmentVersion` (`is_locked` immutability in `save`/`delete`), `AssessmentItem`, `ReportReleaseMode` | Complete |
| Attempts & Responses | `apps.attempts` | `AssessmentAttempt`, `AttemptResponse`, `AttemptResponseRevision`, `AttemptSession`, `AttemptStateHistory` | Complete |
| Telemetry Events | `apps.assessment_events` | `AssessmentEvent` (22 immutable event types, `(user, client_event_id)` uniqueness) | Complete |
| Scoring & Diagnostics | `apps.scoring` | `CalculationVersion`, `ScoringCalculation`, `ItemResult`, `AggregatedPerformance`, `DerivedFeature`, `DiagnosticFinding`, `ReportSnapshot` | Complete |
| Commerce & Access | `apps.commerce` | `Product`, `ProductAssessmentMapping`, `Coupon`, `PaymentOrder`, `Entitlement`, `SupportNote` | Complete |
| Audit | `apps.audit` | `AuditLog` (append-only) | Complete |

## Telemetry Event Coverage Comparison
The existing `AssessmentEvent.EventType` enum enforces append-only immutability and covers 22 event types:
- **Attempt lifecycle:** `ATTEMPT_CREATED`, `ATTEMPT_STARTED`, `ATTEMPT_RESUMED`, `ATTEMPT_SUBMITTED`, `ATTEMPT_TIMED_OUT` *(no `ATTEMPT_PAUSED` — PTLens MVP uses continuous server-authoritative timing with controlled resume).*
- **Question interactions:** `QUESTION_VIEWED`, `ANSWER_SELECTED`, `ANSWER_CHANGED`, `QUESTION_FLAGGED`, `QUESTION_UNFLAGGED`, `QUESTION_NAVIGATED`, `QUESTION_REVISITED`.
- **Session & connectivity:** `SESSION_STARTED`, `SESSION_HEARTBEAT`, `PAGE_VISIBILITY_CHANGED`, `SESSION_INTERRUPTED` *(connection lost)*, `SESSION_RECONNECTED` *(connection restored)*.
- **Autosave & recovery:** `AUTOSAVE_REQUESTED`, `AUTOSAVE_CONFIRMED`, `AUTOSAVE_FAILED`, `SYNC_STARTED`, `SYNC_COMPLETED` *(exam recovered)*.

## What Is Added in This Task
- 5 idempotent, development-guarded Django management commands under `apps/questions/management/commands/`:
  - `seed_demo_taxonomy`
  - `seed_demo_questions`
  - `seed_demo_candidates`
  - `seed_demo_assessments`
  - `seed_demo_data`
- Automated verification suite `backend/tests/test_demo_assessment_foundation.py` covering all 6 dimensions, 45 synthetic MCQs, 5 demo candidates, 3 published assessments, idempotency, immutability, RBAC, and all **7 scripted synthetic behaviour scenarios** (executed strictly in the test DB).
- Final documentation `docs/features/PTLENS_DEMO_ASSESSMENT_DATA.md`.
