from django.db import IntegrityError
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiExample, OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.roles.permissions import IsActiveNotSuspended, user_has_permission
from .models import AssessmentEvent
from .serializers import AssessmentEventCreateSerializer, AssessmentEventSerializer


class EventPagination(PageNumberPagination):
    page_size = 50
    max_page_size = 200


class AssessmentEventListCreateView(APIView):
    """Ingest append-only assessment events and retrieve authorized event streams."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(
        tags=["Assessment Events"],
        summary="List assessment events",
        description=(
            "Returns persisted assessment events ordered by attempt_id, sequence_number, "
            "and server_received_at. Candidates see only their own events. "
            "Administrators and Support with `events.view_all` may filter by `user_id`."
        ),
        parameters=[
            OpenApiParameter("attempt_id", str, description="Filter by attempt UUID"),
            OpenApiParameter("event_type", str, description="Filter by event type"),
            OpenApiParameter("question_id", str, description="Filter by question UUID"),
            OpenApiParameter("user_id", str, description="Filter by user UUID (Admin/Support only)"),
        ],
        responses={200: AssessmentEventSerializer(many=True)},
    )
    def get(self, request):
        can_view_all = user_has_permission(request.user, "events.view_all")
        qs = AssessmentEvent.objects.select_related("user").all()

        if can_view_all:
            user_id_param = request.query_params.get("user_id")
            if user_id_param:
                qs = qs.filter(user_id=user_id_param)
        else:
            qs = qs.filter(user=request.user)

        attempt_id = request.query_params.get("attempt_id")
        if attempt_id:
            qs = qs.filter(attempt_id=attempt_id)

        event_type = request.query_params.get("event_type")
        if event_type:
            qs = qs.filter(event_type=event_type.upper())

        question_id = request.query_params.get("question_id")
        if question_id:
            qs = qs.filter(question_id=question_id)

        qs = qs.order_by("attempt_id", "sequence_number", "server_received_at")

        paginator = EventPagination()
        page = paginator.paginate_queryset(qs, request)
        serializer = AssessmentEventSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)

    @extend_schema(
        tags=["Assessment Events"],
        summary="Ingest a single assessment event",
        description=(
            "Append-only ingestion endpoint for the Phase 1 event-capture proof of concept. "
            "Rejects duplicate `client_event_id` values per user with HTTP 409 Conflict."
        ),
        request=AssessmentEventCreateSerializer,
        responses={201: AssessmentEventSerializer},
        examples=[
            OpenApiExample(
                "Answer selected example",
                value={
                    "client_event_id": "unique-event-001",
                    "event_type": "ANSWER_SELECTED",
                    "attempt_id": "11111111-1111-4111-8111-111111111111",
                    "question_id": "22222222-2222-4222-8222-222222222222",
                    "client_timestamp": "2026-12-19T10:30:00Z",
                    "sequence_number": 1,
                    "payload": {"selected_option": "B"},
                },
                request_only=True,
            )
        ],
    )
    def post(self, request):
        serializer = AssessmentEventCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        client_event_id = serializer.validated_data["client_event_id"]

        if AssessmentEvent.objects.filter(
            user=request.user, client_event_id=client_event_id
        ).exists():
            return Response(
                {
                    "error": {
                        "code": "DUPLICATE_EVENT",
                        "message": (
                            f"Event with client_event_id '{client_event_id}' has "
                            "already been recorded."
                        ),
                        "details": {"client_event_id": client_event_id},
                    }
                },
                status=status.HTTP_409_CONFLICT,
            )

        try:
            seq = serializer.validated_data.get("sequence_number")
            if seq is None:
                from django.db.models import Max

                last_seq = (
                    AssessmentEvent.objects.filter(
                        user=request.user,
                        attempt_id=serializer.validated_data.get("attempt_id"),
                    ).aggregate(max_seq=Max("sequence_number"))["max_seq"]
                    or 0
                )
                seq = last_seq + 1
            event = serializer.save(user=request.user, sequence_number=seq)
        except IntegrityError:
            return Response(
                {
                    "error": {
                        "code": "DUPLICATE_EVENT",
                        "message": (
                            f"Event with client_event_id '{client_event_id}' has "
                            "already been recorded."
                        ),
                        "details": {"client_event_id": client_event_id},
                    }
                },
                status=status.HTTP_409_CONFLICT,
            )

        return Response(
            AssessmentEventSerializer(event).data,
            status=status.HTTP_201_CREATED,
        )


class AssessmentEventDetailView(APIView):
    """Retrieve a single persisted event (owner or authorized Admin/Support)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(
        tags=["Assessment Events"],
        summary="Get assessment event detail",
        responses={200: AssessmentEventSerializer},
    )
    def get(self, request, event_id):
        event = get_object_or_404(AssessmentEvent.objects.select_related("user"), id=event_id)
        can_view_all = user_has_permission(request.user, "events.view_all")
        if event.user_id != request.user.id and not can_view_all:
            return Response(
                {
                    "error": {
                        "code": "permission_denied",
                        "message": "You do not have permission to view this event.",
                        "details": {},
                    }
                },
                status=status.HTTP_403_FORBIDDEN,
            )
        return Response(AssessmentEventSerializer(event).data)
