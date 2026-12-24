# PTLens Reviewer Dashboard & Authentication Fix

## Root Cause of Redirect to `/app/editor/dashboard`
Audit of live PostgreSQL and `AuditLog` proved that the login redirect logic was **not** malfunctioning — `review@gmail.com` (`pavan review`) had actually been created with the `CONTENT_EDITOR` role:
```
STAFF_CREATED {'role': 'CONTENT_EDITOR', 'target_email': 'review@gmail.com', 'onboarding_mode': 'DIRECT_PASSWORD'}
```
- Corrected `review@gmail.com` in PostgreSQL to `REVIEWER` (5 permissions) and recorded an explicit `STAFF_ROLE_CHANGED` audit entry.
- Updated `frontend/src/utils/roleRouting.ts`:
  - `REVIEWER` → `/app/reviewer/dashboard`.
  - `isRouteAllowedForRole()` keeps `REVIEWER` on `/app/reviewer/*` and `CONTENT_EDITOR` on `/app/editor/*`.
- Split `AppRouter.tsx` guards so `/app/editor/*` requires `["ADMINISTRATOR", "CONTENT_EDITOR"]` and `/app/reviewer/*` requires `["ADMINISTRATOR", "REVIEWER"]`.

## Backend Implementation (`/api/v1/reviewer/`)
Reused existing `Question`, `QuestionVersion`, `QuestionReviewComment`, `Notification`, and `AuditLog` models (no new models or migrations).
- Files: `backend/apps/questions/reviewer_views.py`, `backend/apps/questions/reviewer_urls.py`, mounted in `backend/config/urls.py`.
- All endpoints enforce `[IsAuthenticated, IsActiveNotSuspended, IsAdminOrReviewer]`.
- Endpoints:
  - `GET /api/v1/reviewer/dashboard/`
  - `GET /api/v1/reviewer/pending-reviews/`
  - `GET /api/v1/reviewer/my-reviews/`
  - `GET /api/v1/reviewer/reviews/<uuid:question_id>/`
  - `POST /api/v1/reviewer/reviews/<uuid:question_id>/comments/`
  - `POST /api/v1/reviewer/reviews/<uuid:question_id>/approve/` (row-locked `select_for_update`, locks version, audits, notifies editor)
  - `POST /api/v1/reviewer/reviews/<uuid:question_id>/return/` (requires comment, audits, notifies editor)
  - `GET /api/v1/reviewer/history/` (read-only)
  - `GET /api/v1/reviewer/queue/` (read-only)

## Frontend Implementation
Independent Reviewer workspace under `frontend/src/features/reviewer/`:
- `ReviewerDashboardPage.tsx` → `/app/reviewer/dashboard`
- `ReviewerPendingPage.tsx` → `/app/reviewer/pending-reviews`
- `ReviewerWorkspacePage.tsx` → `/app/reviewer/reviews/:id` (preview, answer key verification, quality checklist, persistent comments, approve/return actions)
- `ReviewerMyReviewsPage.tsx` → `/app/reviewer/my-reviews`
- `ReviewerHistoryPage.tsx` → `/app/reviewer/history`
- `ReviewerQueuePage.tsx` → `/app/reviewer/queue`
- `ProfilePage` → `/app/reviewer/profile`

## Verification
- Backend: `python manage.py check` + `pytest tests/test_reviewer_dashboard.py`
- Frontend: `npm run typecheck`, `npm run lint --max-warnings 0`, `npm run build`
