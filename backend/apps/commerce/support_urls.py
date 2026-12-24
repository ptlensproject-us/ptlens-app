from django.urls import path
from .support_views import (
    SupportActivityListView,
    SupportAttemptDetailView,
    SupportAttemptsListView,
    SupportCandidateDetailView,
    SupportCandidateListView,
    SupportDashboardView,
    SupportPaymentsListView,
    SupportRequestsListCreateView,
)

urlpatterns = [
    path("dashboard/", SupportDashboardView.as_view(), name="support-dashboard"),
    path("candidates/", SupportCandidateListView.as_view(), name="support-candidates"),
    path("candidates/<uuid:user_id>/", SupportCandidateDetailView.as_view(), name="support-candidate-detail"),
    path("payments/", SupportPaymentsListView.as_view(), name="support-payments"),
    path("attempts/", SupportAttemptsListView.as_view(), name="support-attempts"),
    path("attempts/<uuid:attempt_id>/", SupportAttemptDetailView.as_view(), name="support-attempt-detail"),
    path("activity/", SupportActivityListView.as_view(), name="support-activity"),
    path("requests/", SupportRequestsListCreateView.as_view(), name="support-requests"),
]
