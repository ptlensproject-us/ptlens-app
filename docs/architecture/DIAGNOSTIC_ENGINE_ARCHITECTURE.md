# Diagnostic Engine Architecture

The diagnostic engine is a **generic, declarative rule evaluator** designed to protect PTLens intellectual property.

- Rules are stored in versioned `DiagnosticConfigurationVersion.rules_json`.
- Only validated comparison operators (`gte`, `lte`, `gt`, `lt`, `eq`, `neq`) are evaluated against computed numeric features.
- Arbitrary code execution (`eval`, `exec`, dynamic imports) is strictly forbidden.
- No proprietary PTLens diagnostic thresholds, weights, or classifications are hardcoded in the repository.
- When no active configuration exists, processing completes cleanly with **0 findings**.
- Candidate endpoints never expose rule definitions.
