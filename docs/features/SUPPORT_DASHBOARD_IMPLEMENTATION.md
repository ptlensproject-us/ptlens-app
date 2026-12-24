# PTLens Global RBAC Fix & Support Dashboard Implementation

## Root Cause of Misassigned Staff Accounts (`review@gmail.com` & `support1@gmail.com`)
Live PostgreSQL + `AuditLog` inspection proved that **both** accounts created via direct password mode had actually been persisted as `CONTENT_EDITOR`:
- `support1@gmail.com` (`support ss`, `DIRECT_PASSWORD`) → `STAFF_CREATED {'role': 'CONTENT_EDITOR'}`
- `review@gmail.com` (`pavan review`, `DIRECT_PASSWORD`) → `STAFF_CREATED {'role': 'CONTENT_EDITOR'}`
- By contrast, `support@gmail.com` (`INVITATION`) was properly persisted as `SUPPORT`.

**Why it happened:** `TeamManagementPage.tsx` defaulted `createForm.role` to `"CONTENT_EDITOR"` with no empty placeholder option. Any admin who submitted the Create Staff modal without explicitly changing the dropdown silently created a `CONTENT_EDITOR`.

### Permanent Fixes Applied
1. `frontend/src/features/administration/TeamManagementPage.tsx`: Defaulted `createForm.role` to `""` (`"Select a role..."`, required validation) so admins must explicitly pick `Content Editor`, `Reviewer`, or `Support`.
2. Updated both `review@gmail.com` → `REVIEWER` and `support1@gmail.com` → `SUPPORT` in PostgreSQL with explicit `STAFF_ROLE_CHANGED` audit entries.
3. Updated `frontend/src/utils/roleRouting.ts`:
   - `ADMINISTRATOR` → `/app/admin/dashboard`
   - `CONTENT_EDITOR` → `/app/editor/dashboard`
   - `REVIEWER` → `/app/reviewer/dashboard`
   - `SUPPORT` → `/app/support/dashboard`
   - `CANDIDATE` → `/app`

## Backend Support APIs (`/api/v1/support/`)
Reused existing `User`, `PaymentOrder`, `Entitlement`, `AssessmentAttempt`, `AttemptResponse`, `AssessmentEvent`, `SupportNote`, and `AuditLog` models (zero new models or migrations).
- Files: `backend/apps/commerce/support_views.py`, `backend/apps/commerce/support_urls.py`, mounted in `backend/config/urls.py`.
- All endpoints enforce `[IsAuthenticated, IsActiveNotSuspended, IsAdminOrSupport]`.
- Endpoints: `dashboard/`, `candidates/`, `candidates/<id>/`, `payments/` (includes automatic `diagnosis` for paid-but-no-access), `attempts/`, `attempts/<id>/`, `activity/`, and `requests/` (creates `SupportNote` + audit logs).

## Frontend Support Workspace
Independent pages under `frontend/src/features/support/`:
- `SupportDashboardPage.tsx` → `/app/support/dashboard`
- `SupportCandidatesPage.tsx` → `/app/support/candidates`
- `SupportCandidateDetailPage.tsx` → `/app/support/candidates/:id`
- `SupportPaymentsPage.tsx` → `/app/support/payments`
- `SupportAttemptsPage.tsx` → `/app/support/attempts`
- `SupportAttemptDetailPage.tsx` → `/app/support/attempts/:id`
- `SupportActivityPage.tsx` → `/app/support/activity`
- `SupportRequestsPage.tsx` → `/app/support/requests`
- `ProfilePage` → `/app/support/profile`

## Verification
- Backend: `python manage.py check` + `pytest tests/test_support_dashboard.py`
- Frontend: `npm run typecheck`, `npm run lint --max-warnings 0`, `npm run build`
