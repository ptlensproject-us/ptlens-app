from django.urls import path
from .views import (
    AdminUserListView,
    AssignUserRoleView,
    ContentWorkspaceStatusView,
    PlatformConfigView,
    RevokeUserRoleView,
    RoleListView,
)

urlpatterns = [
    path("roles/", RoleListView.as_view(), name="admin-roles-list"),
    path("users/", AdminUserListView.as_view(), name="admin-users-list"),
    path("users/<uuid:user_id>/roles/", AssignUserRoleView.as_view(), name="admin-user-role-assign"),
    path(
        "users/<uuid:user_id>/roles/<str:role_code>/",
        RevokeUserRoleView.as_view(),
        name="admin-user-role-revoke",
    ),
    path("config/", PlatformConfigView.as_view(), name="admin-platform-config"),
    path(
        "content/workspace-status/",
        ContentWorkspaceStatusView.as_view(),
        name="editorial-workspace-status",
    ),
]
