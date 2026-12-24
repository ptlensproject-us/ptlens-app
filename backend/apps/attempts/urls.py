from django.urls import path
from .views import (
    AdminAttemptDiagnosticsView,
    AttemptDetailView,
    AttemptEventsIngestView,
    AttemptHeartbeatView,
    AttemptQuestionsView,
    AttemptResponseSaveView,
    AttemptStartView,
    AttemptStateView,
    AttemptSubmitView,
    AttemptSyncView,
    CandidateAssessmentAvailabilityView,
    CandidateAssessmentInstructionsView,
    CandidateAssessmentsListView,
    CandidateAttemptHistoryView,
    CandidateDashboardView,
    CandidateEntitlementsListView,
    CandidateReportsListView,
)

urlpatterns = [
    # Candidate portal
    path("candidate/dashboard/", CandidateDashboardView.as_view(), name="candidate-dashboard"),
    path("candidate/assessments/", CandidateAssessmentsListView.as_view(), name="candidate-assessments"),
    path(
        "candidate/assessments/<uuid:assessment_id>/instructions/",
        CandidateAssessmentInstructionsView.as_view(),
        name="candidate-assessment-instructions",
    ),
    path(
        "candidate/assessments/<uuid:assessment_id>/availability/",
        CandidateAssessmentAvailabilityView.as_view(),
        name="candidate-assessment-availability",
    ),
    path("candidate/attempt-history/", CandidateAttemptHistoryView.as_view(), name="candidate-attempt-history"),
    path("candidate/entitlements/", CandidateEntitlementsListView.as_view(), name="candidate-entitlements"),
    path("candidate/reports/", CandidateReportsListView.as_view(), name="candidate-reports"),
    # Attempt execution & telemetry
    path("attempts/start/", AttemptStartView.as_view(), name="attempt-start"),
    path("attempts/<uuid:attempt_id>/", AttemptDetailView.as_view(), name="attempt-detail"),
    path("attempts/<uuid:attempt_id>/questions/", AttemptQuestionsView.as_view(), name="attempt-questions"),
    path("attempts/<uuid:attempt_id>/state/", AttemptStateView.as_view(), name="attempt-state"),
    path("attempts/<uuid:attempt_id>/responses/", AttemptResponseSaveView.as_view(), name="attempt-responses-save"),
    path("attempts/<uuid:attempt_id>/events/", AttemptEventsIngestView.as_view(), name="attempt-events-ingest"),
    path("attempts/<uuid:attempt_id>/sync/", AttemptSyncView.as_view(), name="attempt-sync"),
    path("attempts/<uuid:attempt_id>/submit/", AttemptSubmitView.as_view(), name="attempt-submit"),
    path("attempts/<uuid:attempt_id>/heartbeat/", AttemptHeartbeatView.as_view(), name="attempt-heartbeat"),
    # Admin/Support diagnostics
    path(
        "admin/attempts/<uuid:attempt_id>/diagnostics/",
        AdminAttemptDiagnosticsView.as_view(),
        name="admin-attempt-diagnostics",
    ),
]
