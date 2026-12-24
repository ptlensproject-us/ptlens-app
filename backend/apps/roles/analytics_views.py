from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db.models import Count, Max, Min, Q
from django.db.models.functions import TruncDate
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.assessment_events.models import AssessmentEvent
from apps.assessments.models import Assessment, AssessmentStatus
from apps.questions.models import Question, QuestionStatus
from apps.roles.constants import ROLE_ADMINISTRATOR, ROLE_CANDIDATE, ROLE_SUPPORT
from apps.roles.permissions import (
    IsActiveNotSuspended,
    IsEditorialStaff,
    user_has_any_role,
)

User = get_user_model()


def _compute_growth_pct(current_count: int, previous_count: int) -> float | None:
    """Compute percentage growth strictly from verified historical records."""
    if previous_count == 0:
        return None
    return round(((current_count - previous_count) / previous_count) * 100.0, 1)


def _window_growth(queryset, date_field: str = "created_at", days: int = 30) -> float | None:
    now = timezone.now()
    current_start = now - timedelta(days=days)
    previous_start = now - timedelta(days=days * 2)
    current_period = queryset.filter(**{f"{date_field}__gte": current_start}).count()
    previous_period = queryset.filter(
        **{f"{date_field}__gte": previous_start, f"{date_field}__lt": current_start}
    ).count()
    return _compute_growth_pct(current_period, previous_period)


class AdminAnalyticsSummaryView(APIView):
    """Database-backed KPI summary for the PTLens Admin Dashboard.

    Only returns counts supported by verified models. Missing modules
    (attempt completion scoring & outcome distributions) explicitly return
    available=False with no fabricated numbers.
    """

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]

    @extend_schema(
        tags=["Admin Analytics"],
        summary="Get database-backed admin dashboard KPI summary",
    )
    def get(self, request):
        candidate_qs = User.objects.filter(user_roles__role__code=ROLE_CANDIDATE).distinct()
        total_candidates = candidate_qs.count()
        candidates_growth = _window_growth(candidate_qs, "created_at", 30)

        question_qs = Question.objects.all()
        q_counts = question_qs.aggregate(
            total=Count("id"),
            draft=Count("id", filter=Q(status=QuestionStatus.DRAFT)),
            review=Count("id", filter=Q(status=QuestionStatus.REVIEW)),
            approved=Count("id", filter=Q(status=QuestionStatus.APPROVED)),
            retired=Count("id", filter=Q(status=QuestionStatus.RETIRED)),
        )
        questions_growth = _window_growth(question_qs, "created_at", 30)

        assessment_qs = Assessment.objects.all()
        published_qs = assessment_qs.filter(status=AssessmentStatus.PUBLISHED)
        total_assessments = assessment_qs.count()
        published_assessments = published_qs.count()
        published_growth = _window_growth(published_qs, "created_at", 30)

        # Attempts are currently tracked via append-only AssessmentEvent sessions
        # (no dedicated Attempt scoring/submission model exists yet).
        event_attempts_qs = AssessmentEvent.objects.exclude(attempt_id__isnull=True)
        total_attempt_sessions = event_attempts_qs.values("attempt_id").distinct().count()

        now = timezone.now()
        cur_start = now - timedelta(days=30)
        prev_start = now - timedelta(days=60)
        cur_attempts = (
            event_attempts_qs.filter(server_received_at__gte=cur_start)
            .values("attempt_id")
            .distinct()
            .count()
        )
        prev_attempts = (
            event_attempts_qs.filter(
                server_received_at__gte=prev_start,
                server_received_at__lt=cur_start,
            )
            .values("attempt_id")
            .distinct()
            .count()
        )
        attempts_growth = _compute_growth_pct(cur_attempts, prev_attempts)

        return Response(
            {
                "generated_at": now.isoformat(),
                "metrics": {
                    "registered_candidates": {
                        "available": True,
                        "value": total_candidates,
                        "growth_pct": candidates_growth,
                        "comparison_period": "vs. last 30 days",
                        "source": "users",
                    },
                    "total_questions": {
                        "available": True,
                        "value": q_counts["total"] or 0,
                        "growth_pct": questions_growth,
                        "comparison_period": "vs. last 30 days",
                        "breakdown": {
                            "draft": q_counts["draft"] or 0,
                            "review": q_counts["review"] or 0,
                            "approved": q_counts["approved"] or 0,
                            "retired": q_counts["retired"] or 0,
                        },
                        "source": "questions",
                    },
                    "published_assessments": {
                        "available": True,
                        "value": published_assessments,
                        "total_assessments": total_assessments,
                        "growth_pct": published_growth,
                        "comparison_period": "vs. last 30 days",
                        "source": "assessments",
                    },
                    "total_attempts": {
                        "available": True,
                        "value": total_attempt_sessions,
                        "growth_pct": attempts_growth,
                        "comparison_period": "vs. last 30 days",
                        "source": "assessment_events",
                        "note": "Distinct attempt sessions recorded in append-only event telemetry.",
                    },
                    "completed_attempts": {
                        "available": False,
                        "value": None,
                        "growth_pct": None,
                        "comparison_period": "vs. last 30 days",
                        "source": None,
                        "reason": "Attempt submission and scoring module not yet configured.",
                    },
                },
            }
        )


class AssessmentActivityAnalyticsView(APIView):
    """Time-series attempt activity aggregated in PostgreSQL from AssessmentEvent."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]

    @extend_schema(
        tags=["Admin Analytics"],
        summary="Get time-series assessment activity",
        parameters=[
            OpenApiParameter(
                name="range",
                type=str,
                required=False,
                description="Date range window: 7d, 30d, or 90d (default: 30d).",
            )
        ],
    )
    def get(self, request):
        range_param = request.query_params.get("range", "30d").lower()
        days_map = {"7d": 7, "30d": 30, "90d": 90}
        days = days_map.get(range_param, 30)
        normalized_range = f"{days}d"

        now = timezone.now()
        start_date = (now - timedelta(days=days - 1)).date()

        rows = (
            AssessmentEvent.objects.filter(
                server_received_at__date__gte=start_date,
                attempt_id__isnull=False,
            )
            .annotate(day=TruncDate("server_received_at"))
            .values("day")
            .annotate(attempts=Count("attempt_id", distinct=True))
            .order_by("day")
        )
        attempts_by_day = {
            row["day"].isoformat(): row["attempts"]
            for row in rows
            if row["day"] is not None
        }

        series = []
        for offset in range(days):
            day_str = (start_date + timedelta(days=offset)).isoformat()
            series.append(
                {
                    "date": day_str,
                    "attempts": attempts_by_day.get(day_str, 0),
                    "completions": None,
                }
            )

        has_any_activity = any(point["attempts"] > 0 for point in series)
        return Response(
            {
                "range": normalized_range,
                "series": series,
                "has_activity": has_any_activity,
                "completions_available": False,
                "source": "assessment_events",
            }
        )


class AttemptOutcomesAnalyticsView(APIView):
    """Honest placeholder until server-side diagnostic scoring engine is enabled."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]

    @extend_schema(
        tags=["Admin Analytics"],
        summary="Get attempt outcome distribution (unavailable until scoring module exists)",
    )
    def get(self, request):
        return Response(
            {
                "available": False,
                "reason": "Diagnostic scoring and outcome thresholds are not yet implemented.",
                "total_completed": None,
                "distribution": [],
            }
        )


class RecentAttemptsView(APIView):
    """Paginated, searchable list of recent attempt sessions derived from AssessmentEvent.

    Never exposes protected question answers or proprietary diagnostic configurations.
    """

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]

    @extend_schema(
        tags=["Admin Analytics"],
        summary="List recent attempt sessions from telemetry events",
        parameters=[
            OpenApiParameter(name="search", type=str, required=False),
            OpenApiParameter(name="status", type=str, required=False),
            OpenApiParameter(name="ordering", type=str, required=False),
            OpenApiParameter(name="page", type=int, required=False),
            OpenApiParameter(name="page_size", type=int, required=False),
        ],
    )
    def get(self, request):
        search = (request.query_params.get("search") or "").strip()
        ordering = (request.query_params.get("ordering") or "-last_event_at").strip()
        status_filter = (request.query_params.get("status") or "").strip().upper()

        try:
            page = max(1, int(request.query_params.get("page", 1)))
        except ValueError:
            page = 1
        try:
            page_size = min(50, max(1, int(request.query_params.get("page_size", 10))))
        except ValueError:
            page_size = 10

        # If caller filters specifically for COMPLETED, no completion model exists yet.
        if status_filter == "COMPLETED":
            return Response(
                {
                    "count": 0,
                    "page": page,
                    "page_size": page_size,
                    "module_status": "events_only",
                    "results": [],
                }
            )

        qs = AssessmentEvent.objects.exclude(attempt_id__isnull=True).select_related("user")
        if search:
            qs = qs.filter(
                Q(user__email__icontains=search)
                | Q(user__profile__display_name__icontains=search)
                | Q(user__profile__first_name__icontains=search)
                | Q(user__profile__last_name__icontains=search)
            )

        grouped = qs.values(
            "attempt_id",
            "user_id",
            "user__email",
            "user__profile__display_name",
            "user__profile__first_name",
            "user__profile__last_name",
        ).annotate(
            event_count=Count("id"),
            started_at=Min("server_received_at"),
            last_event_at=Max("server_received_at"),
        )

        allowed_orders = {
            "last_event_at": "last_event_at",
            "-last_event_at": "-last_event_at",
            "started_at": "started_at",
            "-started_at": "-started_at",
            "event_count": "event_count",
            "-event_count": "-event_count",
        }
        grouped = grouped.order_by(allowed_orders.get(ordering, "-last_event_at"))

        total_count = grouped.count()
        start = (page - 1) * page_size
        end = start + page_size
        rows = list(grouped[start:end])

        results = []
        for row in rows:
            display = (
                row["user__profile__display_name"]
                or f"{row['user__profile__first_name'] or ''} {row['user__profile__last_name'] or ''}".strip()
                or row["user__email"]
            )
            results.append(
                {
                    "attempt_id": str(row["attempt_id"]),
                    "candidate_id": str(row["user_id"]),
                    "candidate_name": display,
                    "candidate_email": row["user__email"],
                    "assessment_title": "Telemetry Session",
                    "score": None,
                    "status": "IN_PROGRESS",
                    "event_count": row["event_count"],
                    "started_at": row["started_at"].isoformat() if row["started_at"] else None,
                    "completed_at": None,
                    "last_event_at": row["last_event_at"].isoformat() if row["last_event_at"] else None,
                }
            )

        return Response(
            {
                "count": total_count,
                "page": page,
                "page_size": page_size,
                "module_status": "events_only",
                "results": results,
            }
        )


class AdminGlobalSearchView(APIView):
    """Permission-filtered server-side global search across authorized resources."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]

    @extend_schema(
        tags=["Admin Search"],
        summary="Global search across authorized candidates, assessments, questions, and attempts",
        parameters=[OpenApiParameter(name="q", type=str, required=True)],
    )
    def get(self, request):
        query = (request.query_params.get("q") or "").strip()
        if len(query) < 2:
            return Response(
                {
                    "query": query,
                    "categories": {
                        "candidates": [],
                        "assessments": [],
                        "questions": [],
                        "attempts": [],
                    },
                }
            )

        can_view_candidates = user_has_any_role(
            request.user, {ROLE_ADMINISTRATOR, ROLE_SUPPORT}
        )

        candidates = []
        if can_view_candidates:
            cand_qs = (
                User.objects.filter(
                    Q(email__icontains=query)
                    | Q(profile__display_name__icontains=query)
                    | Q(profile__first_name__icontains=query)
                    | Q(profile__last_name__icontains=query)
                )
                .select_related("profile")
                .order_by("-created_at")[:5]
            )
            for u in cand_qs:
                profile = getattr(u, "profile", None)
                label = (
                    (profile.display_name if profile else "")
                    or f"{profile.first_name if profile else ''} {profile.last_name if profile else ''}".strip()
                    or u.email
                )
                candidates.append(
                    {
                        "id": str(u.id),
                        "title": label,
                        "subtitle": u.email,
                        "href": "/app/admin",
                    }
                )

        assessments = []
        asm_qs = Assessment.objects.filter(
            Q(title__icontains=query) | Q(code__icontains=query)
        ).order_by("-updated_at")[:5]
        for a in asm_qs:
            assessments.append(
                {
                    "id": str(a.id),
                    "title": a.title,
                    "subtitle": f"{a.code} · {a.status}",
                    "href": "/app/assessments",
                }
            )

        questions = []
        q_qs = (
            Question.objects.filter(
                Q(question_code__icontains=query)
                | Q(current_version__stem__icontains=query)
            )
            .select_related("current_version")
            .order_by("-updated_at")[:5]
        )
        for q in q_qs:
            stem = q.current_version.stem if q.current_version else ""
            questions.append(
                {
                    "id": str(q.id),
                    "title": q.question_code,
                    "subtitle": (stem[:72] + "...") if len(stem) > 72 else stem,
                    "href": "/app/questions",
                }
            )

        attempts = []
        if can_view_candidates:
            evt_qs = (
                AssessmentEvent.objects.exclude(attempt_id__isnull=True)
                .filter(
                    Q(user__email__icontains=query)
                    | Q(attempt_id__icontains=query)
                )
                .values("attempt_id", "user__email")
                .distinct()[:5]
            )
            for row in evt_qs:
                attempts.append(
                    {
                        "id": str(row["attempt_id"]),
                        "title": f"Session {str(row['attempt_id'])[:8]}",
                        "subtitle": row["user__email"],
                        "href": "/app/events",
                    }
                )

        return Response(
            {
                "query": query,
                "categories": {
                    "candidates": candidates,
                    "assessments": assessments,
                    "questions": questions,
                    "attempts": attempts,
                },
            }
        )
