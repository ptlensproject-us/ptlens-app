from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.roles.permissions import IsActiveNotSuspended
from .models import Notification
from .serializers import NotificationSerializer


class NotificationListView(APIView):
    """List authenticated user's notifications and unread count."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(
        tags=["Notifications"],
        summary="List notifications for the authenticated user",
    )
    def get(self, request):
        qs = Notification.objects.filter(recipient=request.user).order_by("-created_at")
        unread_count = qs.filter(is_read=False).count()
        items = qs[:50]
        return Response(
            {
                "unread_count": unread_count,
                "results": NotificationSerializer(items, many=True).data,
            }
        )


class NotificationMarkReadView(APIView):
    """Mark a single notification belonging to the current user as read."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(
        tags=["Notifications"],
        summary="Mark a notification as read",
    )
    def post(self, request, notification_id):
        notification = get_object_or_404(
            Notification, id=notification_id, recipient=request.user
        )
        if not notification.is_read:
            notification.is_read = True
            notification.read_at = timezone.now()
            notification.save(update_fields=["is_read", "read_at"])
        return Response(NotificationSerializer(notification).data)


class NotificationMarkAllReadView(APIView):
    """Mark all unread notifications for the authenticated user as read."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(
        tags=["Notifications"],
        summary="Mark all notifications as read",
    )
    def post(self, request):
        updated = Notification.objects.filter(
            recipient=request.user, is_read=False
        ).update(is_read=True, read_at=timezone.now())
        return Response({"updated": updated, "unread_count": 0}, status=status.HTTP_200_OK)
