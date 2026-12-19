from rest_framework.permissions import BasePermission

from .constants import (
    ROLE_ADMINISTRATOR,
    ROLE_CANDIDATE,
    ROLE_CONTENT_EDITOR,
    ROLE_REVIEWER,
    ROLE_SUPPORT,
)


def user_has_any_role(user, role_codes: set[str]) -> bool:
    if not user or not user.is_authenticated or getattr(user, "is_suspended", False):
        return False
    return user.user_roles.filter(role__code__in=role_codes).exists()


def user_has_permission(user, permission_code: str) -> bool:
    if not user or not user.is_authenticated or getattr(user, "is_suspended", False):
        return False
    return user.user_roles.filter(
        role__permissions__code=permission_code
    ).exists()


class IsActiveNotSuspended(BasePermission):
    message = "Your account is inactive or suspended."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and not getattr(user, "is_suspended", False)
        )


class HasAnyRole(BasePermission):
    """Subclass or configure `allowed_roles` on the view."""

    allowed_roles: set[str] = set()
    message = "You do not have the required role to access this resource."

    def has_permission(self, request, view) -> bool:
        roles = getattr(view, "allowed_roles", self.allowed_roles)
        return user_has_any_role(request.user, set(roles))


class HasPermissionCode(BasePermission):
    """Checks for a granular RBAC permission code declared on the view."""

    required_permission: str = ""
    message = "You do not have permission to perform this action."

    def has_permission(self, request, view) -> bool:
        code = getattr(view, "required_permission", self.required_permission)
        if not code:
            return False
        return user_has_permission(request.user, code)


class IsAdministrator(HasAnyRole):
    allowed_roles = {ROLE_ADMINISTRATOR}
    message = "Administrator access is required."


class IsContentEditor(HasAnyRole):
    allowed_roles = {ROLE_CONTENT_EDITOR}
    message = "Content Editor access is required."


class IsReviewer(HasAnyRole):
    allowed_roles = {ROLE_REVIEWER}
    message = "Reviewer access is required."


class IsSupport(HasAnyRole):
    allowed_roles = {ROLE_SUPPORT}
    message = "Support access is required."


class IsCandidate(HasAnyRole):
    allowed_roles = {ROLE_CANDIDATE}
    message = "Candidate access is required."


class IsAdminOrSupport(HasAnyRole):
    allowed_roles = {ROLE_ADMINISTRATOR, ROLE_SUPPORT}
    message = "Administrator or Support access is required."


class IsEditorialStaff(HasAnyRole):
    allowed_roles = {ROLE_ADMINISTRATOR, ROLE_CONTENT_EDITOR, ROLE_REVIEWER}
    message = "Editorial staff access is required."
