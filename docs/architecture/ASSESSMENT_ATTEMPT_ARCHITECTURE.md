# Assessment Attempt Architecture

PTLens strictly separates:
1. **Published Content (`assessments`, `questions`):** Immutable `AssessmentVersion` & `QuestionVersion`.
2. **Attempt Lifecycle (`AssessmentAttempt`, `AttemptStateHistory`):** Exact FK to `AssessmentVersion`, server-authoritative `started_at`/`deadline_at`/`submitted_at`/`timed_out_at`.
3. **Current Response State (`AttemptResponse`):** One mutable row per `(attempt, question_version)` protected by optimistic `revision` counter.
4. **Immutable Interaction History (`AttemptResponseRevision`, `AssessmentEvent`):** Append-only records blocking updates/deletes via model `save()`/`delete()`.
5. **Future Boundaries:** Scoring/diagnostics (M4) and commerce entitlements (M5 via `check_assessment_eligibility()`).
