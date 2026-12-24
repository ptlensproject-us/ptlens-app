# PTLens Admin Team & Role Management Module

## Overview
The Team & Role Management module enables PTLens **ADMINISTRATOR** users to manage the full lifecycle of staff accounts belonging exclusively to the three operational staff roles:
- `CONTENT_EDITOR`
- `REVIEWER`
- `SUPPORT`

This module reuses the existing PTLens `User`, `UserProfile`, `Role`, `UserRole`, `PasswordResetToken`, SimpleJWT `token_blacklist`, and `AuditLog` infrastructure. No new database tables or migrations were required.

## Security & RBAC Rules
- Every endpoint requires `[IsAuthenticated, IsActiveNotSuspended, IsAdministrator]`.
- Unauthenticated requests receive `401 Unauthorized`.
- `CANDIDATE`, `CONTENT_EDITOR`, `REVIEWER`, and `SUPPORT` users receive `403 Forbidden`.
- `ADMINISTRATOR` and `CANDIDATE` roles cannot be created or assigned through this module.
- Administrators cannot modify, deactivate, or delete their own account or other `ADMINISTRATOR` accounts through this module.
- Deactivation, role changes, and archival immediately blacklist all outstanding SimpleJWT refresh tokens for the target user.
- Staff deletion performs a safe **soft archive / deactivation** (`is_active=False`, `is_suspended=True`) so historical questions, reviews, and audit records are never cascade-deleted.
- Passwords and raw invitation tokens are never returned in API responses or recorded in audit logs.

## Backend API Endpoints (`/api/v1/admin/staff/`)
| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/v1/admin/staff/statistics/` | Real PostgreSQL counts: total, active, inactive, and role distribution. |
| `GET` | `/api/v1/admin/staff/` | Paginated staff list with `search`, `role`, `status`, and `ordering`. |
| `POST` | `/api/v1/admin/staff/` | Create a staff account (`CONTENT_EDITOR`, `REVIEWER`, `SUPPORT`) with optional single-use 48-hour password setup invitation email. |
| `GET` | `/api/v1/admin/staff/<uuid:user_id>/` | Retrieve staff account details. |
| `PATCH` | `/api/v1/admin/staff/<uuid:user_id>/` | Update name, email, role (revoking refresh tokens on change), or active status. |
| `POST` | `/api/v1/admin/staff/<uuid:user_id>/deactivate/` | Deactivate account with optional reason and revoke refresh tokens. |
| `POST` | `/api/v1/admin/staff/<uuid:user_id>/reactivate/` | Reactivate a deactivated staff account. |
| `DELETE` | `/api/v1/admin/staff/<uuid:user_id>/` | Safely archive/deactivate the staff account while preserving history. |

## Audit Log Actions
- `STAFF_CREATED`
- `STAFF_INVITATION_SENT`
- `STAFF_UPDATED`
- `STAFF_ROLE_CHANGED` (records `old_role` and `new_role`)
- `STAFF_DEACTIVATED`
- `STAFF_REACTIVATED`
- `STAFF_DELETED` (`deletion_mode: "soft_archive"`)

## Frontend
- Route: `/app/admin/team-management` (guarded by `ADMINISTRATOR`-only `ProtectedRoute`)
- Sidebar: `Platform Operations` → `Team & Role Management` (`UserCog` icon, visible only to `ADMINISTRATOR`)
- Page: `frontend/src/features/administration/TeamManagementPage.tsx`
- Services: `staffService` in `frontend/src/services/endpoints.ts`
- Types: `StaffMember`, `StaffRoleCode`, `StaffStatisticsResponse`, `StaffListResponse` in `frontend/src/types/index.ts`

## Verification
- Backend tests: `backend/tests/test_team_role_management.py`
- Django checks: `python manage.py check` and `python manage.py makemigrations --check --dry-run`
- Frontend checks: `npm run typecheck`, `npm run lint`, and `npm run build`
