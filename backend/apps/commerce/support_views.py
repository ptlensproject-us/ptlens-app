from django.contrib.auth import get_user_model
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.assessment_events.models import AssessmentEvent
from apps.attempts.models import AssessmentAttempt, AttemptResponse, AttemptStatus
from apps.audit.models import AuditLog
from apps.audit.services import record_audit_event
from apps.commerce.models import Entitlement, EntitlementStatus, PaymentOrder, PaymentStatus, SupportNote
from apps.roles.constants import ROLE_CANDIDATE
from apps.roles.permissions import IsActiveNotSuspended, IsAdminOrSupport

User = get_user_model()


class SupportPagination(PageNumberPagination):
    page_size = 20
    max_page_size = 100


class SupportRequestCreateSerializer(serializers.Serializer):
    candidate_id = serializers.UUIDField(required=True)
    category = serializers.CharField(required=False, default="GENERAL", max_length=40)
    note = serializers.CharField(required=True, min_length=3, max_length=2000, trim_whitespace=True)
    escalated_to_admin = serializers.BooleanField(required=False, default=False)


def _display_name(user) -> str:
    profile = getattr(user, "profile", None)
    if profile:
        if profile.display_name:
            return profile.display_name
        full = f"{profile.first_name} {profile.last_name}".strip()
        if full:
            return full
    return user.email


def _diagnose_payment_access(order: PaymentOrder) -> dict:
    """Server-side diagnostic for 'Candidate paid, assessment not visible'."""
    if order.status != PaymentStatus.SUCCESS:
        return {
            "code": "PAYMENT_NOT_CONFIRMED",
            "label": f"Payment status is {order.status}",
            "healthy": False,
        }
    entitlements = list(order.entitlements.all())
    if not entitlements:
        return {
            "code": "MISSING_ENTITLEMENT",
            "label": "Payment succeeded, but no entitlement record exists. Escalate to Admin.",
            "healthy": False,
        }
    now = timezone.now()
    active_ok = False
    for ent in entitlements:
        if ent.status == EntitlementStatus.ACTIVE and (ent.expires_at is None or ent.expires_at > now):
            active_ok = True
            break
    if not active_ok:
        return {
            "code": "ENTITLEMENT_INACTIVE_OR_EXPIRED",
            "label": "Entitlement exists but is expired, revoked, or inactive.",
            "healthy": False,
        }
    return {
        "code": "ACCESS_OK",
        "label": "Payment confirmed and active entitlement verified.",
        "healthy": True,
    }


class SupportDashboardView(APIView):
    """Operational metrics and recent workload for Support staff."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrSupport]

    @extend_schema(tags=["Support Workspace"], summary="Get Support dashboard summary metrics")
    def get(self, request):
        total_candidates = User.objects.filter(user_roles__role__code=ROLE_CANDIDATE).distinct().count()
        total_requests = SupportNote.objects.count()
        escalated_requests = SupportNote.objects.filter(escalated_to_admin=True).count()
        payment_issues = PaymentOrder.objects.filter(status__in=[PaymentStatus.FAILED, PaymentStatus.PENDING]).count()
        active_entitlements = Entitlement.objects.filter(status=EntitlementStatus.ACTIVE).count()
        in_progress_attempts = AssessmentAttempt.objects.filter(status=AttemptStatus.IN_PROGRESS).count()

        recent_requests = [
            {
                "id": str(n.id),
                "candidate_id": str(n.candidate_id),
                "candidate_email": n.candidate.email,
                "author_email": n.author.email if n.author else None,
                "category": n.category,
                "note": n.note[:140],
                "escalated_to_admin": n.escalated_to_admin,
                "created_at": n.created_at.isoformat(),
            }
            for n in SupportNote.objects.select_related("candidate", "author").order_by("-created_at")[:6]
        ]

        recent_activity = [
            {
                "id": str(a.id),
                "action": a.action,
                "actor_email": a.actor.email if a.actor else None,
                "entity_type": a.entity_type,
                "entity_id": a.entity_id,
                "reason": a.reason,
                "created_at": a.created_at.isoformat(),
            }
            for a in AuditLog.objects.select_related("actor")
            .filter(action__startswith="SUPPORT_")
            .order_by("-created_at")[:8]
        ]

        return Response(
            {
                "counts": {
                    "total_candidates": total_candidates,
                    "total_requests": total_requests,
                    "escalated_requests": escalated_requests,
                    "payment_issues": payment_issues,
                    "active_entitlements": active_entitlements,
                    "in_progress_attempts": in_progress_attempts,
                },
                "recent_requests": recent_requests,
                "recent_activity": recent_activity,
            }
        )


class SupportCandidateListView(APIView):
    """Server-side searchable candidate directory for Support troubleshooting."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrSupport]

    @extend_schema(tags=["Support Workspace"], summary="Search candidates for support")
    def get(self, request):
        qs = (
            User.objects.filter(user_roles__role__code=ROLE_CANDIDATE)
            .select_related("profile")
            .prefetch_related("entitlements", "payment_orders")
            .distinct()
        )
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(email__icontains=search)
                | Q(profile__first_name__icontains=search)
                | Q(profile__last_name__icontains=search)
                | Q(profile__display_name__icontains=search)
                | Q(profile__phone_number__icontains=search)
            )
        status_filter = (request.query_params.get("status") or "").strip().lower()
        if status_filter == "suspended":
            qs = qs.filter(is_suspended=True)
        elif status_filter == "active":
            qs = qs.filter(is_active=True, is_suspended=False)

        qs = qs.order_by("-created_at")
        paginator = SupportPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(
            [
                {
                    "id": str(u.id),
                    "candidate_code": f"CND-{str(u.id).replace('-', '')[:8].upper()}",
                    "name": _display_name(u),
                    "email": u.email,
                    "is_active": u.is_active,
                    "is_suspended": u.is_suspended,
                    "is_email_verified": u.is_email_verified,
                    "active_entitlements": u.entitlements.filter(status=EntitlementStatus.ACTIVE).count(),
                    "payment_count": u.payment_orders.count(),
                    "last_login": u.last_login.isoformat() if u.last_login else None,
                    "created_at": u.created_at.isoformat(),
                }
                for u in page
            ]
        )


class SupportCandidateDetailView(APIView):
    """Complete read-only support profile for a single candidate."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrSupport]

    @extend_schema(tags=["Support Workspace"], summary="Inspect candidate account, payments, entitlements, and attempts")
    def get(self, request, user_id):
        candidate = get_object_or_404(
            User.objects.select_related("profile").filter(user_roles__role__code=ROLE_CANDIDATE),
            id=user_id,
        )
        record_audit_event(
            action="SUPPORT_CANDIDATE_INSPECTED",
            entity_type="User",
            entity_id=str(candidate.id),
            request=request,
            metadata={"candidate_email": candidate.email},
        )

        orders = (
            PaymentOrder.objects.filter(candidate=candidate)
            .select_related("product")
            .prefetch_related("entitlements")
            .order_by("-created_at")[:25]
        )
        entitlements = (
            Entitlement.objects.filter(candidate=candidate)
            .select_related("assessment", "product")
            .order_by("-created_at")[:25]
        )
        attempts = (
            AssessmentAttempt.objects.filter(candidate=candidate)
            .select_related("assessment_version__assessment")
            .order_by("-started_at")[:25]
        )
        notes = (
            SupportNote.objects.filter(candidate=candidate)
            .select_related("author")
            .order_by("-created_at")[:25]
        )

        return Response(
            {
                "id": str(candidate.id),
                "candidate_code": f"CND-{str(candidate.id).replace('-', '')[:8].upper()}",
                "name": _display_name(candidate),
                "email": candidate.email,
                "is_active": candidate.is_active,
                "is_suspended": candidate.is_suspended,
                "is_email_verified": candidate.is_email_verified,
                "created_at": candidate.created_at.isoformat(),
                "last_login": candidate.last_login.isoformat() if candidate.last_login else None,
                "payments": [
                    {
                        "id": str(o.id),
                        "product_name": o.product.name,
                        "amount_total": str(o.amount_total),
                        "currency": o.currency,
                        "provider": o.provider,
                        "provider_payment_id": o.provider_payment_id,
                        "status": o.status,
                        "created_at": o.created_at.isoformat(),
                        "diagnosis": _diagnose_payment_access(o),
                    }
                    for o in orders
                ],
                "entitlements": [
                    {
                        "id": str(e.id),
                        "assessment_title": e.assessment.title,
                        "product_name": e.product.name if e.product else None,
                        "source": e.source,
                        "status": e.status,
                        "permitted_attempts": e.permitted_attempts,
                        "starts_at": e.starts_at.isoformat(),
                        "expires_at": e.expires_at.isoformat() if e.expires_at else None,
                    }
                    for e in entitlements
                ],
                "attempts": [
                    {
                        "id": str(a.id),
                        "assessment_title": a.assessment_version.assessment.title,
                        "attempt_number": a.attempt_number,
                        "status": a.status,
                        "started_at": a.started_at.isoformat(),
                        "submitted_at": a.submitted_at.isoformat() if a.submitted_at else None,
                    }
                    for a in attempts
                ],
                "support_notes": [
                    {
                        "id": str(n.id),
                        "category": n.category,
                        "note": n.note,
                        "escalated_to_admin": n.escalated_to_admin,
                        "author_email": n.author.email if n.author else None,
                        "created_at": n.created_at.isoformat(),
                    }
                    for n in notes
                ],
            }
        )


class SupportPaymentsListView(APIView):
    """Read-only payment & entitlement diagnostic listing."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrSupport]

    @extend_schema(tags=["Support Workspace"], summary="Inspect payments with entitlement diagnostics")
    def get(self, request):
        qs = (
            PaymentOrder.objects.select_related("candidate", "product")
            .prefetch_related("entitlements")
            .order_by("-created_at")
        )
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(candidate__email__icontains=search)
                | Q(provider_payment_id__icontains=search)
                | Q(product__name__icontains=search)
            )
        p_status = (request.query_params.get("status") or "").strip().upper()
        if p_status:
            qs = qs.filter(status=p_status)

        paginator = SupportPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(
            [
                {
                    "id": str(o.id),
                    "candidate_id": str(o.candidate_id),
                    "candidate_email": o.candidate.email,
                    "product_name": o.product.name,
                    "amount_total": str(o.amount_total),
                    "currency": o.currency,
                    "provider": o.provider,
                    "provider_payment_id": o.provider_payment_id,
                    "status": o.status,
                    "paid_at": o.paid_at.isoformat() if o.paid_at else None,
                    "created_at": o.created_at.isoformat(),
                    "diagnosis": _diagnose_payment_access(o),
                }
                for o in page
            ]
        )


class SupportAttemptsListView(APIView):
    """Read-only examination attempts listing (no answer keys or scoring internals)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrSupport]

    @extend_schema(tags=["Support Workspace"], summary="List candidate examination attempts for troubleshooting")
    def get(self, request):
        qs = (
            AssessmentAttempt.objects.select_related("candidate", "assessment_version__assessment")
            .order_by("-started_at")
        )
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(candidate__email__icontains=search)
                | Q(assessment_version__assessment__title__icontains=search)
            )
        a_status = (request.query_params.get("status") or "").strip().upper()
        if a_status:
            qs = qs.filter(status=a_status)

        paginator = SupportPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(
            [
                {
                    "id": str(a.id),
                    "candidate_id": str(a.candidate_id),
                    "candidate_email": a.candidate.email,
                    "assessment_title": a.assessment_version.assessment.title,
                    "attempt_number": a.attempt_number,
                    "status": a.status,
                    "current_question_index": a.current_question_index,
                    "started_at": a.started_at.isoformat(),
                    "submitted_at": a.submitted_at.isoformat() if a.submitted_at else None,
                    "resume_eligible": a.status == AttemptStatus.IN_PROGRESS,
                }
                for a in page
            ]
        )


class SupportAttemptDetailView(APIView):
    """Read-only attempt diagnostic view including immutable non-sensitive event timeline."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrSupport]

    @extend_schema(tags=["Support Workspace"], summary="Inspect a single attempt and its event timeline")
    def get(self, request, attempt_id):
        attempt = get_object_or_404(
            AssessmentAttempt.objects.select_related("candidate", "assessment_version__assessment"),
            id=attempt_id,
        )
        last_resp = AttemptResponse.objects.filter(attempt=attempt).order_by("-updated_at").first()
        events = AssessmentEvent.objects.filter(attempt_id=attempt.id).order_by("-client_timestamp")[:40]
        record_audit_event(
            action="SUPPORT_ATTEMPT_INSPECTED",
            entity_type="AssessmentAttempt",
            entity_id=str(attempt.id),
            request=request,
            metadata={"candidate_email": attempt.candidate.email},
        )
        return Response(
            {
                "id": str(attempt.id),
                "candidate_id": str(attempt.candidate_id),
                "candidate_email": attempt.candidate.email,
                "assessment_title": attempt.assessment_version.assessment.title,
                "attempt_number": attempt.attempt_number,
                "status": attempt.status,
                "current_question_index": attempt.current_question_index,
                "started_at": attempt.started_at.isoformat(),
                "submitted_at": attempt.submitted_at.isoformat() if attempt.submitted_at else None,
                "last_saved_at": last_resp.updated_at.isoformat() if last_resp else None,
                "saved_response_count": AttemptResponse.objects.filter(attempt=attempt).count(),
                "resume_eligible": attempt.status == AttemptStatus.IN_PROGRESS,
                "events": [
                    {
                        "id": str(ev.id),
                        "event_type": ev.event_type,
                        "sequence_number": ev.sequence_number,
                        "client_timestamp": ev.client_timestamp.isoformat(),
                        "server_received_at": ev.server_received_at.isoformat(),
                    }
                    for ev in events
                ],
            }
        )


class SupportActivityListView(APIView):
    """Read-only immutable assessment event stream for Support troubleshooting."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrSupport]

    @extend_schema(tags=["Support Workspace"], summary="Inspect immutable assessment events")
    def get(self, request):
        qs = AssessmentEvent.objects.select_related("user").order_by("-server_received_at")
        event_type = (request.query_params.get("event_type") or "").strip().upper()
        if event_type:
            qs = qs.filter(event_type=event_type)
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(user__email__icontains=search)

        paginator = SupportPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(
            [
                {
                    "id": str(ev.id),
                    "user_email": ev.user.email,
                    "attempt_id": str(ev.attempt_id) if ev.attempt_id else None,
                    "event_type": ev.event_type,
                    "sequence_number": ev.sequence_number,
                    "client_timestamp": ev.client_timestamp.isoformat(),
                    "server_received_at": ev.server_received_at.isoformat(),
                }
                for ev in page
            ]
        )


class SupportRequestsListCreateView(APIView):
    """Create and list real SupportNote tickets/escalations."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrSupport]

    @extend_schema(tags=["Support Workspace"], summary="List support requests and escalations")
    def get(self, request):
        qs = SupportNote.objects.select_related("candidate", "author").order_by("-created_at")
        escalated = (request.query_params.get("escalated") or "").strip().lower()
        if escalated == "true":
            qs = qs.filter(escalated_to_admin=True)
        category = (request.query_params.get("category") or "").strip().upper()
        if category:
            qs = qs.filter(category=category)

        paginator = SupportPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(
            [
                {
                    "id": str(n.id),
                    "candidate_id": str(n.candidate_id),
                    "candidate_email": n.candidate.email,
                    "author_email": n.author.email if n.author else None,
                    "category": n.category,
                    "note": n.note,
                    "escalated_to_admin": n.escalated_to_admin,
                    "created_at": n.created_at.isoformat(),
                }
                for n in page
            ]
        )

    @extend_schema(
        tags=["Support Workspace"],
        summary="Create a support request note or admin escalation",
        request=SupportRequestCreateSerializer,
    )
    def post(self, request):
        serializer = SupportRequestCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        candidate = get_object_or_404(User, id=data["candidate_id"])
        note = SupportNote.objects.create(
            candidate=candidate,
            author=request.user,
            category=data["category"].upper(),
            note=data["note"],
            escalated_to_admin=data["escalated_to_admin"],
        )
        record_audit_event(
            action="SUPPORT_ESCALATED" if note.escalated_to_admin else "SUPPORT_REQUEST_CREATED",
            entity_type="SupportNote",
            entity_id=str(note.id),
            request=request,
            reason=note.category,
            metadata={"candidate_email": candidate.email, "escalated": note.escalated_to_admin},
        )
        return Response(
            {
                "id": str(note.id),
                "candidate_id": str(candidate.id),
                "candidate_email": candidate.email,
                "author_email": request.user.email,
                "category": note.category,
                "note": note.note,
                "escalated_to_admin": note.escalated_to_admin,
                "created_at": note.created_at.isoformat(),
            },
            status=status.HTTP_201_CREATED,
        )
