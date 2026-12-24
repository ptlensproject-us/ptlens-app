# PTLens Conditional Staff Password Creation & Centralized Role-Based Login

## Overview
Administrators create `CONTENT_EDITOR`, `REVIEWER`, and `SUPPORT` staff accounts using either:
1. **Invitation-based onboarding** (`send_invitation: true`): Hides password inputs and sends a single-use, 48-hour hashed `PasswordResetToken` setup link.
2. **Direct initial password creation** (`send_invitation: false`): Dynamically displays `Password *` and `Confirm Password *` below `Role Assignment *` with show/hide toggles, client + Django server-side password validation, and immediate bcrypt/PBKDF2 hashing via `User.objects.create_user()`.

All five roles (`ADMINISTRATOR`, `CANDIDATE`, `CONTENT_EDITOR`, `REVIEWER`, `SUPPORT`) authenticate through the single centralized `/login` page.

## Backend API Contracts
- `POST /api/v1/admin/staff/`
  - **Invitation mode:** `{ first_name, last_name?, email, role, is_active, send_invitation: true }` (rejects password fields if passed).
  - **Direct mode:** `{ first_name, last_name?, email, role, is_active, send_invitation: false, password, confirm_password }` (enforces match and Django `validate_password`).
  - Returns `invitation_status`: `"SENT" | "FAILED" | "DEFERRED_INACTIVE" | "NOT_APPLICABLE"` and `password_setup_pending`.
- `POST /api/v1/admin/staff/<uuid:user_id>/resend-invitation/`
  - Administrator only. Invalidates older unused setup tokens, issues a fresh 48-hour single-use token, sends the invitation email, and returns `502` if delivery fails so failures are never silently masked.

## Centralized Role-Based Dashboard Mapping
Implemented in `frontend/src/utils/roleRouting.ts` (`getDefaultDashboardForRoles`), backed by `primary_role` returned from Django `CurrentUserSerializer` (never hardcoded emails or `localStorage`):
- `ADMINISTRATOR` → `/app/admin/dashboard`
- `CONTENT_EDITOR` → `/app/questions`
- `REVIEWER` → `/app/questions?status=REVIEW`
- `SUPPORT` → `/app/admin`
- `CANDIDATE` → `/app`
- Unknown / missing role → Logs out and displays an authentication error (never defaults to Candidate).

## Security Controls
- All staff endpoints enforce `[IsAuthenticated, IsActiveNotSuspended, IsAdministrator]`.
- Passwords are never stored in plaintext, never returned in API responses, never logged in `AuditLog`, and cleared on modal close, mode switch, or submission failure.
- `STAFF_CREATED` logs `onboarding_mode: "INVITATION" | "DIRECT_PASSWORD"`.
- Role changes and account deactivation revoke outstanding SimpleJWT refresh tokens.

## Verification
- Backend tests: `backend/tests/test_team_role_management.py` (14 test cases covering both onboarding modes, validation, token reuse/invalidation, email failure handling, RBAC, and centralized login for all 5 roles).
- Frontend checks: `npm run typecheck`, `npm run lint --max-warnings 0`, and `npm run build`.
