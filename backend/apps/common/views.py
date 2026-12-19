from django.core.cache import cache
from django.db import connection
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView


class HealthCheckResponseSerializer(serializers.Serializer):
    status = serializers.CharField()
    service = serializers.CharField()
    version = serializers.CharField()
    timestamp = serializers.DateTimeField()
    checks = serializers.DictField(child=serializers.CharField())


class HealthCheckView(APIView):
    """Liveness and dependency readiness endpoint."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(
        tags=["System"],
        summary="Health check",
        description="Returns API liveness along with PostgreSQL and Redis readiness.",
        responses={200: HealthCheckResponseSerializer, 503: HealthCheckResponseSerializer},
    )
    def get(self, request):
        checks = {"database": "ok", "cache": "ok"}
        overall_ok = True

        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
        except Exception:
            checks["database"] = "unavailable"
            overall_ok = False

        try:
            cache_key = "ptlens_health_ping"
            cache.set(cache_key, "1", timeout=5)
            if cache.get(cache_key) != "1":
                checks["cache"] = "unavailable"
                overall_ok = False
        except Exception:
            checks["cache"] = "unavailable"
            overall_ok = False

        payload = {
            "status": "ok" if overall_ok else "degraded",
            "service": "ptlens-api",
            "version": "1.0.0-phase1",
            "timestamp": timezone.now().isoformat(),
            "checks": checks,
        }
        http_status = status.HTTP_200_OK if overall_ok else status.HTTP_503_SERVICE_UNAVAILABLE
        return Response(payload, status=http_status)
