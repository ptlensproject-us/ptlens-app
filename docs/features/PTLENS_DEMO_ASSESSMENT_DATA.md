# PTLens Demo Assessment Data & Foundation

## Overview
Populates a complete, idempotent, synthetic development foundation for testing the PTLens Question Bank, Taxonomy, Reviewer Workflow, Assessment Builder, Entitlements, and upcoming Behavioural Telemetry verification — **without duplicating any models or migrations**.

## Seeded Taxonomy (6 Dimensions, 20 Values)
All dimensions and values are tagged `[DEMO]` in PostgreSQL (`apps.taxonomy`):
- `subject` (SINGLE, required): Professional Knowledge, Professional Ethics, Analytical Reasoning
- `topic` (SINGLE, required): Fundamental Concepts, Professional Responsibilities, Decision Making, Compliance, Problem Solving, Applied Reasoning
- `difficulty` (SINGLE, required): Easy, Medium, Hard
- `knowledge-area` (SINGLE): Recall, Understanding, Application, Analysis
- `skill` (MULTIPLE): Critical Thinking, Logical Reasoning, Decision Making, Problem Solving
- `question-type` (SINGLE): Conceptual, Scenario Based, Application Based

## Seeded Demo Questions (`PTL-DEMO-001` – `PTL-DEMO-045`)
45 original synthetic development/testing MCQs (not official licensure items). Every question has:
- 4 answer options with exactly 1 correct answer
- Explanation & synthetic reference disclaimer
- All 6 taxonomy dimension mappings
- Explicit `QuestionReviewComment` entries (`SUBMITTED` → `APPROVED`)
- Immutable locked `QuestionVersion` (`v1`, `is_locked=True`)

| Group | Codes | Easy | Medium | Hard | Total |
| --- | --- | --- | --- | --- | --- |
| A — Professional Foundations | `PTL-DEMO-001`–`015` | 5 | 7 | 3 | 15 |
| B — Applied Reasoning | `PTL-DEMO-016`–`030` | 4 | 7 | 4 | 15 |
| C — Professional Scenarios | `PTL-DEMO-031`–`045` | 3 | 7 | 5 | 15 |

## Seeded Demo Candidates (5 Accounts)
- `demo.candidate01@example.com` (Aarav Mehta `[DEMO]`)
- `demo.candidate02@example.com` (Elena Rostova `[DEMO]`)
- `demo.candidate03@example.com` (Marcus Chen `[DEMO]`)
- `demo.candidate04@example.com` (Priya Nair `[DEMO]`)
- `demo.candidate05@example.com` (David Okafor `[DEMO]`)

Created with `CANDIDATE` role, `CandidateProfile` (`cohort_label="DEMO-COHORT"`), immutable Terms & Privacy consents, and hashed passwords from `DEMO_CANDIDATE_PASSWORD` (or a random generated password if unset in dev).

## Seeded Published Demo Assessments (3 Immutable Assessments)
| Code | Title | Questions | Duration | Distribution | Randomize | Attempts |
| --- | --- | --- | --- | --- | --- | --- |
| `PTL-ASM-FOUNDATIONS` | PTLens Professional Foundations – Demo Assessment | 15 | 20 min | 5E / 7M / 3H | Questions & Options | 3 |
| `PTL-ASM-REASONING` | PTLens Applied Reasoning – Demo Assessment | 15 | 25 min | 4E / 7M / 4H | Questions & Options | 3 |
| `PTL-ASM-SCENARIOS` | PTLens Professional Scenarios – Demo Assessment | 15 | 30 min | 3E / 7M / 5H | Questions & Options | 3 |

Each assessment references exact approved locked `QuestionVersion` records, is linked to a separate `Product` via `ProductAssessmentMapping`, and grants `ACTIVE` `Entitlement` records to all 5 demo candidates (15 total demo entitlements).

## Idempotent Management Commands
All commands enforce a `settings.DEBUG` guard (pass `--allow-non-debug` for staging):
```bash
python manage.py seed_demo_taxonomy
python manage.py seed_demo_questions
python manage.py seed_demo_candidates
python manage.py seed_demo_assessments
python manage.py seed_demo_data
```

## Live PostgreSQL Idempotency Verification
- Run 1: 6 dimensions (1 new), 20 new values, 45 questions, 5 candidates, 3 assessments, 15 entitlements.
- Run 2: **0 new** across every entity — confirmed idempotent.

## Synthetic Behaviour Scenarios & Telemetry Readiness
All 7 PRD scenarios (Normal Candidate, Frequent Answer Changes, Question Revisit, Flagging/Unflagging, Network Interruption & Recovery + Idempotency, Timeout Immutability, Unanswered Questions) are validated strictly in the automated test DB in `backend/tests/test_demo_assessment_foundation.py` without polluting live candidate history tables.
