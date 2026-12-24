# PTLens Content Editor Dashboard

## Root Cause of `/unauthorized` Redirect
Inspection of live PostgreSQL confirmed `akhil@gmail.com` already had `is_active=True`, `is_suspended=False`, role `CONTENT_EDITOR`, and all 8 editorial permissions assigned. The redirect to `/unauthorized` occurred in `frontend/src/features/authentication/LoginPage.tsx` because `location.state.from` (for example `/app/admin/team-management` from a previous admin session) was blindly prioritized over `getDefaultDashboardForRoles()`.

### Fix Applied
- Added `isRouteAllowedForRole(pathname, role)` in `frontend/src/utils/roleRouting.ts`.
- Updated `LoginPage.tsx` to only honor `requestedFrom` when the authenticated user's backend-assigned role is permitted to access that route; otherwise it navigates to the role's default dashboard.
- Mapped `CONTENT_EDITOR` → `/app/editor/dashboard`.

## Backend Implementation
Reused all existing `questions`, `taxonomy`, `audit`, and `roles` models (no duplicate models or migrations).
- Added `EditorDashboardSummaryView` at `GET /api/v1/questions/editor-dashboard/` protected by `[IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]`.
  - Returns real PostgreSQL counts: `total_questions`, `draft_questions`, `in_review_questions`, `approved_questions`, `retired_questions`, `returned_for_revision`.
  - Returns `content_progress`, `recent_questions`, `work_queue` (returned revisions + drafts missing tags + drafts awaiting completion), and content-scoped `recent_activity` (never leaks admin user/role/payment logs).

## Frontend Implementation
- Created `frontend/src/features/content/ContentEditorDashboardPage.tsx` at `/app/editor/dashboard`.
- Updated `AdminSidebar.tsx` so `CONTENT_EDITOR` sees editorial navigation (`Overview`, `Question Bank`, `Create Question`, `My Drafts`, `Submitted for Review`, `Bulk Import`, `Exports`, `Taxonomy & Tags`, `Settings`) without admin-only links.
- Added `EditorDashboardSummary` type (`frontend/src/types/index.ts`) and `questionsService.getEditorDashboard()` (`frontend/src/services/endpoints.ts`).
- Protected `/app/editor/dashboard` inside the existing `["ADMINISTRATOR", "CONTENT_EDITOR", "REVIEWER"]` route guard in `AppRouter.tsx`.

## Security & RBAC Boundaries
- `CONTENT_EDITOR` can view/create/edit drafts, assign taxonomy tags, upload media, submit for review, import drafts, and export permitted questions.
- `CONTENT_EDITOR` receives `403` on admin staff/roles/config APIs and reviewer approve/reject actions.
- `CANDIDATE` and `SUPPORT` receive `403` on `/api/v1/questions/editor-dashboard/`.
- Inactive/suspended editors are blocked.

## Verification
- Backend tests: `backend/tests/test_content_editor_dashboard.py`
- Django check: `python manage.py check`
- Frontend checks: `npm run typecheck`, `npm run lint --max-warnings 0`, `npm run build`
