# Scoring Engine Architecture

- Uses exact-match evaluation against `AssessmentItem.question_version` and protected `QuestionOption.is_correct`.
- Uses `Decimal` with `ROUND_HALF_UP` to `0.01` precision for `raw_score`, `max_score`, `display_percentage`, and taxonomy aggregations.
- Never uses floating-point arithmetic for grading.
- Supports unequal marks per question via `marks_map`.
- Zero maximum score safely produces `0.00%`.
- Recalculations never overwrite previous runs: a new `ScoringCalculation` links `previous_calculation` and sets prior `is_latest = False`.
