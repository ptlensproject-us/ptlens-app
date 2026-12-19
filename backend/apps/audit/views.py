from drf_spectacular.utils import extend_schema
from rest_framework import generics
from rest_framework.permissions import IsAuthenticated

from apps.roles.permissions import IsActiveNotSuspended, IsAdministrator
from .models import AuditLog
from .serializers import AuditLogSerializer


@extend_schema(tags=["Audit Logs"], summary="List audit logs")
class AuditLogListView(generics.ListAPIView):
    """Read-only list of immutable audit logs (Administrator only)."""

    serializer_class = AuditLogSerializer
    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]
    filterset_fields = ["action", "entity_type", "entity_id", "actor"]
    ordering_fields = ["created_at"]
    ordering = ["-created_at"]

    def get_queryset(self):
        return AuditLog.objects.select_related("actor").all()
