from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)

urlpatterns = [
    path("admin/", admin.site.urls),
    # OpenAPI Schema & Interactive Documentation
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path(
        "api/docs/",
        SpectacularSwaggerView.as_view(url_name="schema"),
        name="swagger-ui",
    ),
    path(
        "api/redoc/",
        SpectacularRedocView.as_view(url_name="schema"),
        name="redoc",
    ),
    # Versioned API v1
    path("api/v1/", include("apps.common.urls")),
    path("api/v1/auth/", include("apps.accounts.urls")),
    path("api/v1/admin/", include("apps.roles.urls")),
    path("api/v1/audit-logs/", include("apps.audit.urls")),
    path("api/v1/assessment-events/", include("apps.assessment_events.urls")),
    path("api/v1/taxonomy/", include("apps.taxonomy.urls")),
    path("api/v1/questions/", include("apps.questions.urls")),
    path("api/v1/reviewer/", include("apps.questions.reviewer_urls")),
    path("api/v1/support/", include("apps.commerce.support_urls")),
    path("api/v1/assessments/", include("apps.assessments.urls")),
    path("api/v1/notifications/", include("apps.notifications.urls")),
    path("api/v1/", include("apps.attempts.urls")),
    path("api/v1/", include("apps.scoring.urls")),
    path("api/v1/", include("apps.commerce.urls")),
]
