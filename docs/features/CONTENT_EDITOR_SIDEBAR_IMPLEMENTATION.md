# PTLens Content Editor Sidebar & Functional Modules

## Problem Resolved
Previously, multiple Content Editor sidebar items pointed to `/app/questions` with query parameters (`?new=1`, `?status=DRAFT`, `?tab=import`, `?tab=export`), causing React Router `NavLink` to highlight **six items simultaneously** and bundling bulk import/export controls inside Question Bank.

Every Content Editor module now has its **own dedicated pathname**, isolated component, single active highlight, and strict RBAC boundary.

## Sidebar & Route Matrix (`CONTENT_EDITOR`)
| Section | Sidebar Item | Route | Component | Backend APIs |
| --- | --- | --- | --- | --- |
| Overview | Overview | `/app/editor/dashboard` | `ContentEditorDashboardPage` | `GET /api/v1/questions/editor-dashboard/` |
| Content Management | Question Bank | `/app/editor/questions` | `EditorQuestionBankPage` | `GET /api/v1/questions/`, `POST .../duplicate/`, `GET .../versions/` |
| Content Management | Create Question | `/app/editor/questions/create` | `EditorQuestionFormPage` | `POST /api/v1/questions/`, `POST .../submit-review/` |
| Content Management | Edit / View Question | `/app/editor/questions/:id` | `EditorQuestionFormPage` | `GET/PATCH /api/v1/questions/:id/`, `POST .../assets/` |
| Content Management | My Drafts | `/app/editor/drafts` | `EditorDraftsPage` | `GET /api/v1/questions/?status=DRAFT`, `POST .../submit-review/` |
| Content Management | Submitted for Review | `/app/editor/submissions` | `EditorSubmissionsPage` | `GET /api/v1/questions/?status=REVIEW\|APPROVED`, `GET .../editor-dashboard/` |
| Content Management | Bulk Import | `/app/editor/import` | `EditorImportPage` | `GET .../import-template/`, `POST .../import/preview/`, `POST .../import/commit/`, `GET .../import-history/` |
| Content Management | Exports | `/app/editor/exports` | `EditorExportsPage` | `GET /api/v1/questions/export/?status=...` |
| Content Management | Taxonomy & Tags | `/app/editor/taxonomy` | `TaxonomyPage` | `GET /api/v1/taxonomy/dimensions/` (read/assign only for editor) |
| Assessment Management | Assessments | `/app/editor/assessments` | `AssessmentsPage` | `GET /api/v1/assessments/` (read-only for editor) |
| Account | My Profile | `/app/editor/profile` | `ProfilePage` | `PATCH /api/v1/auth/profile/`, `POST /api/v1/auth/password/change/` |

## RBAC Decisions
- **Hidden from `CONTENT_EDITOR`:** `Attempts`, `Results & Reports`, `Settings`, `Candidates`, `Team & Role Management`, `Audit Logs`, `Products & Access`, `Transactions`, `Entitlements`, `Data & Exports`, `Support Center`.
- Reason: `ROLE_CONTENT_EDITOR` does not hold `attempts.troubleshoot`, `events.view_all`, `audit.view`, or `config.manage` permissions.
- Existing `ADMINISTRATOR`, `REVIEWER`, `SUPPORT`, and `CANDIDATE` routes and sidebars remain unchanged.
- Zero new database models or migrations were needed.

## Verification
- Frontend: `npm run typecheck`, `npm run lint --max-warnings 0`, `npm run build`
- Backend: existing `pytest tests/test_content_editor_dashboard.py` & `tests/test_team_role_management.py`
