from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.assessment_events.models import AssessmentEvent
from apps.assessments.models import Assessment, AssessmentStatus
from apps.roles.permissions import IsActiveNotSuspended, IsAdminOrSupport
from .models import AssessmentAttempt, AttemptSession, AttemptStatus
from .services import (
    check_assessment_eligibility,
    enforce_deadline_if_expired,
    record_telemetry_event,
    remaining_seconds,
    save_attempt_response,
    start_or_resume_attempt,
    submit_attempt,
)


def _serialize_attempt_summary(attempt: AssessmentAttempt) -> dict:
    has_report = False
    try:
        from apps.scoring.models import ReportSnapshot

        has_report = ReportSnapshot.objects.filter(attempt_id=attempt.id).exists()
    except Exception:
        has_report = False

    return {
        "attempt_id": str(attempt.id),
        "assessment_id": str(attempt.assessment_id),
        "assessment_code": attempt.assessment.code,
        "assessment_title": attempt.assessment_version.title,
        "assessment_version_number": attempt.assessment_version.version_number,
        "attempt_number": attempt.attempt_number,
        "status": attempt.status,
        "started_at": attempt.started_at.isoformat(),
        "duration_minutes": attempt.duration_minutes,
        "deadline_at": attempt.deadline_at.isoformat() if attempt.deadline_at else None,
        "server_now": timezone.now().isoformat(),
        "remaining_seconds": remaining_seconds(attempt),
        "submitted_at": attempt.submitted_at.isoformat() if attempt.submitted_at else None,
        "timed_out_at": attempt.timed_out_at.isoformat() if attempt.timed_out_at else None,
        "submission_type": attempt.submission_type,
        "current_question_index": attempt.current_question_index,
        "total_questions": attempt.assessment_version.question_count,
        "report_available": has_report,
    }


class StartAttemptSerializer(serializers.Serializer):
    assessment_id = serializers.UUIDField()
    session_id = serializers.CharField(required=False, allow_blank=True, max_length=128)


class SaveResponseSerializer(serializers.Serializer):
    question_version_id = serializers.UUIDField()
    selected_option_keys = serializers.ListField(
        child=serializers.CharField(max_length=16), required=False, allow_empty=True
    )
    is_flagged = serializers.BooleanField(required=False)
    expected_revision = serializers.IntegerField(required=False, min_value=0)
    client_event_id = serializers.CharField(required=False, allow_blank=True, max_length=128)
    client_timestamp = serializers.DateTimeField(required=False)
    current_question_index = serializers.IntegerField(required=False, min_value=0)


class TelemetryEventItemSerializer(serializers.Serializer):
    event_type = serializers.ChoiceField(choices=AssessmentEvent.EventType.choices)
    client_event_id = serializers.CharField(max_length=128)
    question_id = serializers.UUIDField(required=False, allow_null=True)
    client_timestamp = serializers.DateTimeField(required=False)
    sequence_number = serializers.IntegerField(required=False, min_value=1)
    payload = serializers.DictField(required=False, default=dict)


class CandidateDashboardView(APIView):
    """Real PostgreSQL-backed dashboard for authenticated candidates."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Candidate Experience"], summary="Get candidate dashboard")
    def get(self, request):
        user = request.user
        published = (
            Assessment.objects.filter(status=AssessmentStatus.PUBLISHED, published_version__isnull=False)
            .select_related("published_version")
            .order_by("-updated_at")
        )
        attempts = list(
            AssessmentAttempt.objects.filter(candidate=user)
            .select_related("assessment", "assessment_version")
            .order_by("-started_at")
        )
        for att in attempts:
            if att.status == AttemptStatus.IN_PROGRESS:
                enforce_deadline_if_expired(att)

        available_cards = []
        truly_available_count = 0
        in_progress_count = 0
        for asm in published:
            elig = check_assessment_eligibility(user, asm)
            pub = asm.published_version
            available_cards.append(
                {
                    "assessment_id": str(asm.id),
                    "code": asm.code,
                    "title": pub.title,
                    "description": pub.description,
                    "question_count": pub.question_count,
                    "duration_minutes": pub.duration_minutes,
                    "permitted_attempts": pub.permitted_attempts,
                    "access_start": pub.access_start.isoformat() if pub.access_start else None,
                    "access_end": pub.access_end.isoformat() if pub.access_end else None,
                    "eligibility": elig,
                }
            )
            if elig.get("action") == "RESUME":
                in_progress_count += 1
            elif elig.get("eligible") is True and elig.get("action") == "START":
                truly_available_count += 1

        completed_count = sum(
            1 for a in attempts if a.status in (AttemptStatus.SUBMITTED, AttemptStatus.TIMED_OUT)
        )
        reports_available = 0
        try:
            from apps.scoring.models import ReportSnapshot

            reports_available = (
                ReportSnapshot.objects.filter(attempt__candidate=user)
                .values("attempt_id")
                .distinct()
                .count()
            )
        except Exception:
            reports_available = 0

        return Response(
            {
                "summary": {
                    "available_assessments": truly_available_count,
                    "in_progress_attempts": in_progress_count,
                    "completed_attempts": completed_count,
                    "reports_available": reports_available,
                },
                "assessments": available_cards,
                "recent_attempts": [_serialize_attempt_summary(a) for a in attempts[:10]],
            }
        )


class CandidateAssessmentsListView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Candidate Experience"], summary="List published assessments for candidate")
    def get(self, request):
        published = (
            Assessment.objects.filter(status=AssessmentStatus.PUBLISHED, published_version__isnull=False)
            .select_related("published_version")
            .order_by("-updated_at")
        )
        results = []
        for asm in published:
            pub = asm.published_version
            results.append(
                {
                    "assessment_id": str(asm.id),
                    "code": asm.code,
                    "title": pub.title,
                    "description": pub.description,
                    "question_count": pub.question_count,
                    "duration_minutes": pub.duration_minutes,
                    "permitted_attempts": pub.permitted_attempts,
                    "eligibility": check_assessment_eligibility(request.user, asm),
                }
            )
        return Response({"results": results})


class CandidateAssessmentInstructionsView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Candidate Experience"], summary="Get assessment instructions before starting")
    def get(self, request, assessment_id):
        assessment = get_object_or_404(
            Assessment.objects.select_related("published_version"),
            id=assessment_id,
            status=AssessmentStatus.PUBLISHED,
            published_version__isnull=False,
        )
        pub = assessment.published_version
        return Response(
            {
                "assessment_id": str(assessment.id),
                "code": assessment.code,
                "title": pub.title,
                "description": pub.description,
                "instructions": pub.instructions,
                "version_number": pub.version_number,
                "question_count": pub.question_count,
                "duration_minutes": pub.duration_minutes,
                "permitted_attempts": pub.permitted_attempts,
                "randomize_questions": pub.randomize_questions,
                "randomize_options": pub.randomize_options,
                "access_start": pub.access_start.isoformat() if pub.access_start else None,
                "access_end": pub.access_end.isoformat() if pub.access_end else None,
                "eligibility": check_assessment_eligibility(request.user, assessment),
            }
        )


class CandidateAssessmentAvailabilityView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Candidate Experience"], summary="Check assessment availability/eligibility")
    def get(self, request, assessment_id):
        assessment = get_object_or_404(
            Assessment.objects.select_related("published_version"), id=assessment_id
        )
        return Response(check_assessment_eligibility(request.user, assessment))


class CandidateAttemptHistoryView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Candidate Experience"], summary="Get candidate's own attempt history")
    def get(self, request):
        attempts = (
            AssessmentAttempt.objects.filter(candidate=request.user)
            .select_related("assessment", "assessment_version")
            .order_by("-started_at")
        )
        data = []
        for att in attempts:
            if att.status == AttemptStatus.IN_PROGRESS:
                enforce_deadline_if_expired(att)
            summary = _serialize_attempt_summary(att)
            summary["resume_eligible"] = att.status == AttemptStatus.IN_PROGRESS
            data.append(summary)
        return Response({"results": data})


class AttemptStartView(APIView):
    """Transaction-safe start/resume endpoint bound to the immutable published version."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Attempts"], summary="Start or resume an assessment attempt", request=StartAttemptSerializer)
    def post(self, request):
        serializer = StartAttemptSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        assessment = get_object_or_404(
            Assessment.objects.select_related("published_version"),
            id=serializer.validated_data["assessment_id"],
        )
        session_id = serializer.validated_data.get("session_id", "")
        ua = request.META.get("HTTP_USER_AGENT", "")

        attempt, created, eligibility = start_or_resume_attempt(
            request.user, assessment, session_id=session_id, user_agent=ua
        )
        if not attempt:
            return Response(
                {
                    "error": {
                        "code": eligibility.get("code", "ineligible"),
                        "message": eligibility.get("reason", "Not eligible to start assessment."),
                        "details": eligibility,
                    }
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        payload = _serialize_attempt_summary(attempt)
        payload["created"] = created
        payload["resumed"] = not created
        return Response(payload, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class AttemptDetailView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Attempts"], summary="Get attempt details (owner only)")
    def get(self, request, attempt_id):
        attempt = get_object_or_404(
            AssessmentAttempt.objects.select_related("assessment", "assessment_version"),
            id=attempt_id,
            candidate=request.user,
        )
        enforce_deadline_if_expired(attempt)
        return Response(_serialize_attempt_summary(attempt))


class AttemptQuestionsView(APIView):
    """Returns candidate-safe question payloads (NEVER exposes is_correct or rationale)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Attempts"], summary="Get attempt questions without answer keys")
    def get(self, request, attempt_id):
        attempt = get_object_or_404(
            AssessmentAttempt.objects.select_related("assessment", "assessment_version"),
            id=attempt_id,
            candidate=request.user,
        )
        enforce_deadline_if_expired(attempt)

        items = (
            attempt.assessment_version.items.select_related("question", "question_version")
            .prefetch_related("question_version__options", "question_version__assets")
            .order_by("display_order", "id")
        )
        questions_payload = []
        for idx, it in enumerate(items):
            qv = it.question_version
            questions_payload.append(
                {
                    "index": idx,
                    "display_order": it.display_order,
                    "question_version_id": str(qv.id),
                    "question_code": it.question.question_code,
                    "question_type": it.question.question_type,
                    "stem": qv.stem,
                    "options": [
                        {
                            "option_key": o.option_key,
                            "option_text": o.option_text,
                        }
                        for o in qv.options.all()
                    ],
                    "assets": [
                        {
                            "id": str(a.id),
                            "filename": a.original_filename,
                            "mime_type": a.mime_type,
                        }
                        for a in qv.assets.all()
                    ],
                }
            )
        return Response(
            {
                "attempt_id": str(attempt.id),
                "status": attempt.status,
                "remaining_seconds": remaining_seconds(attempt),
                "server_now": timezone.now().isoformat(),
                "questions": questions_payload,
            }
        )


class AttemptStateView(APIView):
    """Returns saved responses, flags, revisions, and authoritative timer state for resume."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Attempts"], summary="Get current saved state of an attempt")
    def get(self, request, attempt_id):
        attempt = get_object_or_404(
            AssessmentAttempt.objects.select_related("assessment", "assessment_version"),
            id=attempt_id,
            candidate=request.user,
        )
        enforce_deadline_if_expired(attempt)
        responses = {
            str(r.question_version_id): {
                "selected_option_keys": r.selected_option_keys,
                "is_flagged": r.is_flagged,
                "revision": r.revision,
                "saved_at": r.updated_at.isoformat(),
            }
            for r in attempt.responses.all()
        }
        return Response(
            {
                **_serialize_attempt_summary(attempt),
                "responses": responses,
            }
        )


class AttemptResponseSaveView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Attempts"], summary="Save/autosave a candidate response", request=SaveResponseSerializer)
    def post(self, request, attempt_id):
        attempt = get_object_or_404(
            AssessmentAttempt.objects.select_related("assessment", "assessment_version"),
            id=attempt_id,
            candidate=request.user,
        )
        serializer = SaveResponseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        payload, code = save_attempt_response(
            attempt=attempt,
            question_version_id=str(data["question_version_id"]),
            selected_option_keys=data.get("selected_option_keys"),
            is_flagged=data.get("is_flagged"),
            expected_revision=data.get("expected_revision"),
            client_event_id=data.get("client_event_id", ""),
            client_timestamp=data.get("client_timestamp"),
            current_question_index=data.get("current_question_index"),
        )
        return Response(payload, status=code)


class AttemptEventsIngestView(APIView):
    """Idempotent single or batch raw telemetry ingestion with per-event results."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Telemetry"], summary="Ingest telemetry events for an attempt (single or batch)")
    def post(self, request, attempt_id):
        attempt = get_object_or_404(
            AssessmentAttempt,
            id=attempt_id,
            candidate=request.user,
        )
        raw_events = request.data.get("events") if isinstance(request.data, dict) and "events" in request.data else [request.data]
        if not isinstance(raw_events, list) or len(raw_events) > 100:
            return Response(
                {"error": {"code": "invalid_batch", "message": "Provide a list of up to 100 events.", "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        results = []
        created_count = 0
        duplicate_count = 0
        for raw in raw_events:
            ser = TelemetryEventItemSerializer(data=raw)
            if not ser.is_valid():
                results.append({"status": "error", "errors": ser.errors})
                continue
            d = ser.validated_data
            evt, created = record_telemetry_event(
                user=request.user,
                attempt=attempt,
                event_type=d["event_type"],
                client_event_id=d["client_event_id"],
                question_id=d.get("question_id"),
                client_timestamp=d.get("client_timestamp"),
                sequence_number=d.get("sequence_number"),
                payload=d.get("payload", {}),
            )
            if created:
                created_count += 1
                results.append({"client_event_id": d["client_event_id"], "status": "created", "event_id": str(evt.id)})
            else:
                duplicate_count += 1
                results.append({"client_event_id": d["client_event_id"], "status": "duplicate", "event_id": str(evt.id) if evt else None})

        attempt.last_activity_at = timezone.now()
        attempt.save(update_fields=["last_activity_at", "updated_at"])

        return Response(
            {
                "created": created_count,
                "duplicates": duplicate_count,
                "results": results,
            },
            status=status.HTTP_200_OK,
        )


class AttemptSyncView(APIView):
    """Offline recovery sync combining pending responses and telemetry events."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Attempts"], summary="Synchronize pending responses and telemetry after reconnect")
    def post(self, request, attempt_id):
        attempt = get_object_or_404(
            AssessmentAttempt.objects.select_related("assessment", "assessment_version"),
            id=attempt_id,
            candidate=request.user,
        )
        enforce_deadline_if_expired(attempt)

        pending_responses = request.data.get("responses", [])
        pending_events = request.data.get("events", [])
        response_results = []
        conflicts = []

        for r in pending_responses[:50]:
            ser = SaveResponseSerializer(data=r)
            if not ser.is_valid():
                response_results.append({"status": "error", "errors": ser.errors})
                continue
            d = ser.validated_data
            payload, code = save_attempt_response(
                attempt=attempt,
                question_version_id=str(d["question_version_id"]),
                selected_option_keys=d.get("selected_option_keys"),
                is_flagged=d.get("is_flagged"),
                expected_revision=d.get("expected_revision"),
                client_event_id=d.get("client_event_id", ""),
                client_timestamp=d.get("client_timestamp"),
                current_question_index=d.get("current_question_index"),
            )
            if code == 409:
                conflicts.append({"question_version_id": str(d["question_version_id"]), "detail": payload})
            else:
                response_results.append({"question_version_id": str(d["question_version_id"]), "status": "saved", "data": payload})

        events_created = 0
        events_dup = 0
        for raw in pending_events[:100]:
            ser = TelemetryEventItemSerializer(data=raw)
            if not ser.is_valid():
                continue
            d = ser.validated_data
            _, created = record_telemetry_event(
                user=request.user,
                attempt=attempt,
                event_type=d["event_type"],
                client_event_id=d["client_event_id"],
                question_id=d.get("question_id"),
                client_timestamp=d.get("client_timestamp"),
                sequence_number=d.get("sequence_number"),
                payload=d.get("payload", {}),
            )
            if created:
                events_created += 1
            else:
                events_dup += 1

        attempt.refresh_from_db()
        return Response(
            {
                **_serialize_attempt_summary(attempt),
                "responses_synced": len(response_results),
                "conflicts": conflicts,
                "events_created": events_created,
                "events_duplicates": events_dup,
            }
        )


class AttemptSubmitView(APIView):
    """Idempotent final submission endpoint."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Attempts"], summary="Submit and lock an assessment attempt")
    def post(self, request, attempt_id):
        attempt = get_object_or_404(
            AssessmentAttempt.objects.select_related("assessment", "assessment_version"),
            id=attempt_id,
            candidate=request.user,
        )
        payload, code = submit_attempt(attempt, actor=request.user)
        return Response(payload, status=code)


class AttemptHeartbeatView(APIView):
    """Tracks active tab session & detects stale tabs without overwriting responses."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Attempts"], summary="Send session heartbeat and check active tab")
    def post(self, request, attempt_id):
        attempt = get_object_or_404(
            AssessmentAttempt.objects.select_related("assessment", "assessment_version"),
            id=attempt_id,
            candidate=request.user,
        )
        enforce_deadline_if_expired(attempt)
        session_id = str(request.data.get("session_id") or "").strip()[:128]
        if session_id:
            AttemptSession.objects.update_or_create(
                attempt=attempt,
                session_id=session_id,
                defaults={"is_active": True, "user_agent": request.META.get("HTTP_USER_AGENT", "")[:255]},
            )
            is_active_tab = (not attempt.active_session_id) or (attempt.active_session_id == session_id)
        else:
            is_active_tab = True

        return Response(
            {
                "status": attempt.status,
                "remaining_seconds": remaining_seconds(attempt),
                "server_now": timezone.now().isoformat(),
                "is_active_tab": is_active_tab,
                "active_session_id": attempt.active_session_id,
            }
        )


class AdminAttemptDiagnosticsView(APIView):
    """Support/Admin diagnostics view for troubleshooting candidate attempts without DB access."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrSupport]

    @extend_schema(tags=["Admin Analytics"], summary="Inspect attempt state and recent telemetry (Admin/Support)")
    def get(self, request, attempt_id):
        attempt = get_object_or_404(
            AssessmentAttempt.objects.select_related("candidate", "assessment", "assessment_version"),
            id=attempt_id,
        )
        enforce_deadline_if_expired(attempt)
        recent_events = [
            {
                "event_type": e.event_type,
                "sequence_number": e.sequence_number,
                "question_id": str(e.question_id) if e.question_id else None,
                "client_timestamp": e.client_timestamp.isoformat(),
                "server_received_at": e.server_received_at.isoformat(),
            }
            for e in AssessmentEvent.objects.filter(attempt_id=attempt.id).order_by("-server_received_at")[:30]
        ]
        return Response(
            {
                **_serialize_attempt_summary(attempt),
                "candidate_email": attempt.candidate.email,
                "answered_count": attempt.responses.exclude(selected_option_keys=[]).count(),
                "flagged_count": attempt.responses.filter(is_flagged=True).count(),
                "last_activity_at": attempt.last_activity_at.isoformat() if attempt.last_activity_at else None,
                "recent_events": recent_events,
                "resume_eligible": attempt.status == AttemptStatus.IN_PROGRESS,
            }
        )


class CandidateEntitlementsListView(APIView):
    """Scoped list of the authenticated candidate's products & assessment entitlements."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Candidate Experience"], summary="List authenticated candidate's entitlements")
    def get(self, request):
        from apps.commerce.models import Entitlement

        ents = (
            Entitlement.objects.filter(candidate=request.user)
            .select_related("assessment", "product")
            .order_by("-created_at")
        )
        results = []
        for e in ents:
            used = AssessmentAttempt.objects.filter(
                candidate=request.user,
                assessment_id=e.assessment_id,
            ).count()
            remaining = max(0, e.permitted_attempts - used)
            results.append(
                {
                    "id": str(e.id),
                    "assessment_id": str(e.assessment_id),
                    "assessment_code": e.assessment.code,
                    "assessment_title": e.assessment.title,
                    "product_name": e.product.name if e.product else None,
                    "source": e.source,
                    "status": e.status,
                    "permitted_attempts": e.permitted_attempts,
                    "used_attempts": used,
                    "remaining_attempts": remaining,
                    "starts_at": e.starts_at.isoformat(),
                    "expires_at": e.expires_at.isoformat() if e.expires_at else None,
                    "created_at": e.created_at.isoformat(),
                }
            )
        return Response({"count": len(results), "results": results})


class CandidateReportsListView(APIView):
    """Scoped list of immutable released diagnostic report snapshots for the candidate."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Candidate Experience"], summary="List authenticated candidate's released reports")
    def get(self, request):
        from apps.scoring.models import ReportSnapshot

        snaps = (
            ReportSnapshot.objects.filter(attempt__candidate=request.user)
            .select_related("attempt__assessment", "attempt__assessment_version", "scoring_calculation")
            .order_by("-generated_at")
        )
        results = []
        for s in snaps:
            payload = s.payload_json or {}
            results.append(
                {
                    "id": str(s.id),
                    "attempt_id": str(s.attempt_id),
                    "assessment_code": s.attempt.assessment.code,
                    "assessment_title": s.attempt.assessment_version.title,
                    "attempt_number": s.attempt.attempt_number,
                    "report_version": s.report_version,
                    "generated_at": s.generated_at.isoformat(),
                    "payload": payload,
                }
            )
        return Response({"count": len(results), "results": results})
