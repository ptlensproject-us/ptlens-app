from django.urls import path
from .analytics_views import (
    AdminAnalyticsSummaryView,
    AdminGlobalSearchView,
    AssessmentActivityAnalyticsView,
    AttemptOutcomesAnalyticsView,
    RecentAttemptsView,
)
from .candidate_views import (
    CandidateActivateView,
    CandidateDetailView,
    CandidateListView,
    CandidateSuspendView,
)
from .staff_views import (
    StaffDeactivateView,
    StaffDetailUpdateDeleteView,
    StaffListCreateView,
    StaffReactivateView,
    StaffResendInvitationView,
    StaffStatisticsView,
)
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
    # Admin Dashboard Analytics, Recent Attempts & Global Search
    path("analytics/summary/", AdminAnalyticsSummaryView.as_view(), name="admin-analytics-summary"),
    path(
        "analytics/assessment-activity/",
        AssessmentActivityAnalyticsView.as_view(),
        name="admin-assessment-activity",
    ),
    path(
        "analytics/attempt-outcomes/",
        AttemptOutcomesAnalyticsView.as_view(),
        name="admin-attempt-outcomes",
    ),
    path("attempts/recent/", RecentAttemptsView.as_view(), name="admin-attempts-recent"),
    path("search/", AdminGlobalSearchView.as_view(), name="admin-global-search"),
    # Candidate Management
    path("candidates/", CandidateListView.as_view(), name="admin-candidates-list"),
    path("candidates/<uuid:user_id>/", CandidateDetailView.as_view(), name="admin-candidate-detail"),
    path("candidates/<uuid:user_id>/suspend/", CandidateSuspendView.as_view(), name="admin-candidate-suspend"),
    path("candidates/<uuid:user_id>/activate/", CandidateActivateView.as_view(), name="admin-candidate-activate"),
    # Team & Role Management (Administrator only)
    path("staff/statistics/", StaffStatisticsView.as_view(), name="admin-staff-statistics"),
    path("staff/", StaffListCreateView.as_view(), name="admin-staff-list-create"),
    path("staff/<uuid:user_id>/", StaffDetailUpdateDeleteView.as_view(), name="admin-staff-detail-update-delete"),
    path("staff/<uuid:user_id>/deactivate/", StaffDeactivateView.as_view(), name="admin-staff-deactivate"),
    path("staff/<uuid:user_id>/reactivate/", StaffReactivateView.as_view(), name="admin-staff-reactivate"),
    path("staff/<uuid:user_id>/resend-invitation/", StaffResendInvitationView.as_view(), name="admin-staff-resend-invitation"),
]
