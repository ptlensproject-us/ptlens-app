from django.urls import path
from .views import (
    AdminDashboardStatsView,
    AssessmentDetailView,
    AssessmentListCreateView,
    AssessmentPreviewView,
    AssessmentPublishView,
    AssessmentVersionListView,
)

urlpatterns = [
    path("dashboard-stats/", AdminDashboardStatsView.as_view(), name="admin-dashboard-stats"),
    path("", AssessmentListCreateView.as_view(), name="assessments-list-create"),
    path("<uuid:assessment_id>/", AssessmentDetailView.as_view(), name="assessment-detail"),
    path("<uuid:assessment_id>/preview/", AssessmentPreviewView.as_view(), name="assessment-preview"),
    path("<uuid:assessment_id>/publish/", AssessmentPublishView.as_view(), name="assessment-publish"),
    path("<uuid:assessment_id>/versions/", AssessmentVersionListView.as_view(), name="assessment-versions"),
]
