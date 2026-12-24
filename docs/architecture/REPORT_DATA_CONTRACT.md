# Report Data Contract

Produced by `apps.scoring.services.build_report_data_contract(attempt)`. Strictly separates three layers without exposing answer keys or diagnostic rule definitions:

1. **`measured_results`**: `raw_score`, `max_score`, `display_percentage`, `correct_count`, `incorrect_count`, `unanswered_count`, `dimension_breakdowns` (and `items` only when authorized).
2. **`interpretation`**: `available` boolean + structured `findings` generated strictly from an approved `DiagnosticConfigurationVersion`.
3. **`recommendations`**: Entries categorized as `NEXT_STEP` from approved configuration.
4. **`provenance`**: Exact `scoring_version`, `feature_version`, and `diagnostic_config_version` strings.
