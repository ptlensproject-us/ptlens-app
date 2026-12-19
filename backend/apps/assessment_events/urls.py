from django.urls import path
from .views import AssessmentEventDetailView, AssessmentEventListCreateView

urlpatterns = [
    path("", AssessmentEventListCreateView.as_view(), name="assessment-events-list-create"),
    path("<uuid:event_id>/", AssessmentEventDetailView.as_view(), name="assessment-event-detail"),
]
