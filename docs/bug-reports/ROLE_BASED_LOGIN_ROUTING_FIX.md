# Role-Based Authentication & Dashboard Redirection Fix

**Date:** 2026-12-23  
**Affected Account:** `admin@gmail.com` (`id: 6bfa29e6-7d47-4461-b50a-f9da2ea83ac0`)

## 1. Exact Root Cause
Three compounding defects caused `admin@gmail.com` to land on the Candidate Dashboard with `"Candidate"` displayed in the header:
1. **Missing `UserRole` in PostgreSQL:** Django's `createsuperuser` created `admin@gmail.com` with `is_superuser=True, is_staff=True` and **`roles: []`** (no `UserRole` row for `ADMINISTRATOR`).
2. **Unsafe Frontend Fallback:** `ProfileDropdown.tsx` defaulted empty `user.roles` to `"CANDIDATE"` (`user?.roles?.[0] || "CANDIDATE"`).
3. **Hardcoded Post-Login Redirect:** `LoginPage.tsx` always navigated to `/app` (which rendered `CandidateDashboardPage`) instead of resolving the user's authoritative backend role.

## 2. Fixes Implemented
- **Database Data Correction:** Assigned `ADMINISTRATOR` `UserRole` to `admin@gmail.com` preserving its existing UUID and logged `ROLE_ASSIGNED` in `AuditLog` (zero hardcoded emails in source code).
- **Backend (`apps/accounts/models.py` & `serializers.py`):**
  - `UserManager.create_superuser()` now automatically assigns the `ADMINISTRATOR` `UserRole` when roles are seeded.
  - `CurrentUserSerializer` now includes authoritative `primary_role` (`null` if no valid role exists — never defaults to `CANDIDATE`).
- **Frontend (`src/utils/roleRouting.ts`, `LoginPage.tsx`, `ProfileDropdown.tsx`, `AdminSidebar.tsx`, `AppRouter.tsx`):**
  - Centralized role resolution (`ADMINISTRATOR → /app/admin/dashboard`, `CONTENT_EDITOR → /app/questions`, `REVIEWER → /app/questions?status=REVIEW`, `SUPPORT → /app/admin`, `CANDIDATE → /app`, missing/invalid → `null` blocked with error).
  - `ProfileDropdown` displays `"No Role Assigned"` for missing roles instead of `"Candidate"`.
  - `RoleHome` on `/app` redirects privileged roles straight to their own dashboard without flashing the Candidate Dashboard.
  - `AdminSidebar` renders proper Candidate links (`My Assessments`, `Attempt History`) and Support links (`Support Workspace`).
