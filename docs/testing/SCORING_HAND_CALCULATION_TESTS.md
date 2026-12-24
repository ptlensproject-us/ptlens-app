# Scoring Hand-Calculation Verification

Test file: [test_phase4_scoring_and_diagnostics.py](file:///d:/ptlens/backend/tests/test_phase4_scoring_and_diagnostics.py)

| Item | Max Marks | Key | Candidate Response | Expected Status | Expected Marks | Tag |
| --- | ---: | :---: | :---: | :---: | ---: | --- |
| Q-HC1 | 2.00 | B | B | `CORRECT` | 2.00 | `anatomy` |
| Q-HC2 | 2.00 | C | A | `INCORRECT` | 0.00 | `anatomy` |
| Q-HC3 | 1.00 | D | D | `CORRECT` | 1.00 | `physiology` |
| Q-HC4 | 1.00 | A | *(empty)* | `UNANSWERED` | 0.00 | `physiology` |

- **Expected Raw Score:** `3.00`
- **Expected Maximum Score:** `6.00`
- **Expected Display Percentage:** `50.00%`
- **Expected `anatomy` Aggregate:** `2.00 / 4.00 = 50.00%`
- **Expected `physiology` Aggregate:** `1.00 / 2.00 = 50.00%`
