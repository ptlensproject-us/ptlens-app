# Calculation Versioning

Every scoring, feature, and diagnostic run references an immutable version record:
- `CalculationVersion`: `(code, version_number)` unique constraint, `calculation_type` (`SCORING`, `FEATURE`, `DIAGNOSTIC`), `implementation_ref`, `is_active`, `change_notes`.
- `ScoringCalculation.previous_calculation`: Self-referencing FK forming an auditable recalculation lineage chain. Prior calculations are marked `is_latest = False` and **never deleted or overwritten**.
- `DiagnosticConfigurationVersion`: `(code, version_number)` unique constraint.
