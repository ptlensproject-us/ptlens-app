# Feature Processing Architecture

Raw telemetry (`AssessmentEvent`) is never mutated or deleted. `compute_derived_features()` creates a versioned `FeatureCalculation` containing typed `DerivedFeature` entries:

- **Response:** `answered_count`, `unanswered_count`, `answer_revision_count`, `answer_change_events` (`EXACT`).
- **Navigation:** `question_viewed_count`, `question_revisit_count` (`EXACT`).
- **Review:** `flagged_question_count`, `flag_transition_count` (`EXACT`).
- **Timing:** `elapsed_seconds` (`SERVER_AUTHORITATIVE`), `session_interruption_count` / `reconnection_count` (`SIGNAL_ONLY`).

Telemetry limitation: Browser visibility and reconnection signals do not prove active reading time.
