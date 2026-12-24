from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.models import AuditLog
from apps.audit.serializers import AuditLogSerializer
from apps.audit.services import record_audit_event
from apps.roles.constants import ROLE_CANDIDATE
from apps.roles.permissions import (
    IsActiveNotSuspended,
    IsAdministrator,
    IsAdminOrSupport,
)

User = get_user_model()


class SuspendReasonSerializer(serializers.Serializer):
    reason = serializers.CharField(required=True, min_length=3, max_length=500)


class CandidateListView(APIView):
    """Paginated, searchable, filterable candidate directory (Admin/Support)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrSupport]

    @extend_schema(
        tags=["Candidate Management"],
        summary="List candidates with search, filtering, sorting, and pagination",
        parameters=[
            OpenApiParameter(name="search", type=str, required=False),
            OpenApiParameter(name="status", type=str, required=False, description="active | suspended | inactive"),
            OpenApiParameter(name="verified", type=str, required=False, description="true | false"),
            OpenApiParameter(name="ordering", type=str, required=False),
            OpenApiParameter(name="page", type=int, required=False),
            OpenApiParameter(name="page_size", type=int, required=False),
        ],
    )
    def get(self, request):
        qs = (
            User.objects.filter(user_roles__role__code=ROLE_CANDIDATE)
            .select_related("profile", "candidate_profile")
            .prefetch_related("user_roles__role", "consents")
            .distinct()
        )

        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(email__icontains=search)
                | Q(profile__display_name__icontains=search)
                | Q(profile__first_name__icontains=search)
                | Q(profile__last_name__icontains=search)
                | Q(candidate_profile__cohort_label__icontains=search)
            )

        status_filter = (request.query_params.get("status") or "").strip().lower()
        if status_filter == "suspended":
            qs = qs.filter(is_suspended=True)
        elif status_filter == "active":
            qs = qs.filter(is_active=True, is_suspended=False)
        elif status_filter == "inactive":
            qs = qs.filter(is_active=False)

        verified_filter = (request.query_params.get("verified") or "").strip().lower()
        if verified_filter == "true":
            qs = qs.filter(is_email_verified=True)
        elif verified_filter == "false":
            qs = qs.filter(is_email_verified=False)

        ordering = (request.query_params.get("ordering") or "-created_at").strip()
        allowed_orders = {
            "created_at": "created_at",
            "-created_at": "-created_at",
            "email": "email",
            "-email": "-email",
            "last_login": "last_login",
            "-last_login": "-last_login",
        }
        qs = qs.order_by(allowed_orders.get(ordering, "-created_at"))

        try:
            page = max(1, int(request.query_params.get("page", 1)))
        except ValueError:
            page = 1
        try:
            page_size = min(100, max(1, int(request.query_params.get("page_size", 20))))
        except ValueError:
            page_size = 20

        total_count = qs.count()
        start = (page - 1) * page_size
        items = list(qs[start : start + page_size])

        results = []
        for u in items:
            profile = getattr(u, "profile", None)
            cand_profile = getattr(u, "candidate_profile", None)
            display_name = (
                (profile.display_name if profile else "")
                or f"{profile.first_name if profile else ''} {profile.last_name if profile else ''}".strip()
                or u.email
            )
            results.append(
                {
                    "id": str(u.id),
                    "email": u.email,
                    "display_name": display_name,
                    "is_active": u.is_active,
                    "is_email_verified": u.is_email_verified,
                    "is_suspended": u.is_suspended,
                    "suspension_reason": u.suspension_reason,
                    "roles": [ur.role.code for ur in u.user_roles.all()],
                    "cohort_label": cand_profile.cohort_label if cand_profile else "",
                    "onboarding_completed": cand_profile.onboarding_completed if cand_profile else False,
                    "consent_count": u.consents.count(),
                    "created_at": u.created_at.isoformat(),
                    "last_login": u.last_login.isoformat() if u.last_login else None,
                }
            )

        return Response(
            {
                "count": total_count,
                "page": page,
                "page_size": page_size,
                "results": results,
            }
        )


class CandidateDetailView(APIView):
    """Retrieve candidate profile, immutable consents, and audit history (Admin/Support)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrSupport]

    @extend_schema(
        tags=["Candidate Management"],
        summary="Get candidate details, consents, and audit trail",
    )
    def get(self, request, user_id):
        u = get_object_or_404(
            User.objects.select_related("profile", "candidate_profile").prefetch_related(
                "user_roles__role", "consents"
            ),
            id=user_id,
        )
        profile = getattr(u, "profile", None)
        cand_profile = getattr(u, "candidate_profile", None)

        consents = [
            {
                "id": str(c.id),
                "consent_type": c.consent_type,
                "version": c.version,
                "accepted_at": c.accepted_at.isoformat(),
                "ip_address": c.ip_address,
            }
            for c in u.consents.all()[:20]
        ]

        audit_logs = AuditLog.objects.select_related("actor").filter(
            entity_type="User", entity_id=str(u.id)
        )[:20]

        return Response(
            {
                "id": str(u.id),
                "email": u.email,
                "is_active": u.is_active,
                "is_email_verified": u.is_email_verified,
                "email_verified_at": u.email_verified_at.isoformat() if u.email_verified_at else None,
                "is_suspended": u.is_suspended,
                "suspended_at": u.suspended_at.isoformat() if u.suspended_at else None,
                "suspension_reason": u.suspension_reason,
                "roles": [ur.role.code for ur in u.user_roles.all()],
                "created_at": u.created_at.isoformat(),
                "last_login": u.last_login.isoformat() if u.last_login else None,
                "profile": {
                    "first_name": profile.first_name if profile else "",
                    "last_name": profile.last_name if profile else "",
                    "display_name": profile.display_name if profile else "",
                    "phone_number": profile.phone_number if profile else "",
                    "timezone": profile.timezone if profile else "UTC",
                    "locale": profile.locale if profile else "en-US",
                },
                "candidate_profile": {
                    "target_exam_name": cand_profile.target_exam_name if cand_profile else "",
                    "target_exam_date": cand_profile.target_exam_date.isoformat()
                    if cand_profile and cand_profile.target_exam_date
                    else None,
                    "cohort_label": cand_profile.cohort_label if cand_profile else "",
                    "preferred_study_timezone": cand_profile.preferred_study_timezone
                    if cand_profile
                    else "UTC",
                    "onboarding_completed": cand_profile.onboarding_completed if cand_profile else False,
                },
                "consents": consents,
                "audit_history": AuditLogSerializer(audit_logs, many=True).data,
            }
        )


class CandidateSuspendView(APIView):
    """Suspend a user account with mandatory reason and immutable audit entry (Admin only)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(
        tags=["Candidate Management"],
        summary="Suspend a candidate or user account",
        request=SuspendReasonSerializer,
    )
    @transaction.atomic
    def post(self, request, user_id):
        target = get_object_or_404(User, id=user_id)
        if target.id == request.user.id:
            return Response(
                {
                    "error": {
                        "code": "self_suspension_blocked",
                        "message": "Administrators cannot suspend their own account.",
                        "details": {},
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = SuspendReasonSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reason = serializer.validated_data["reason"].strip()

        target.is_suspended = True
        target.suspended_at = timezone.now()
        target.suspension_reason = reason
        target.save(update_fields=["is_suspended", "suspended_at", "suspension_reason", "updated_at"])

        record_audit_event(
            action="ACCOUNT_SUSPENDED",
            entity_type="User",
            entity_id=str(target.id),
            request=request,
            reason=reason,
            metadata={"target_email": target.email},
        )
        return Response(
            {
                "id": str(target.id),
                "is_suspended": True,
                "suspended_at": target.suspended_at.isoformat(),
                "suspension_reason": reason,
            }
        )


class CandidateActivateView(APIView):
    """Reactivate a suspended user account and record an audit entry (Admin only)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(
        tags=["Candidate Management"],
        summary="Reactivate a suspended account",
    )
    @transaction.atomic
    def post(self, request, user_id):
        target = get_object_or_404(User, id=user_id)
        target.is_suspended = False
        target.suspended_at = None
        target.suspension_reason = ""
        target.is_active = True
        target.save(
            update_fields=["is_suspended", "suspended_at", "suspension_reason", "is_active", "updated_at"]
        )

        record_audit_event(
            action="ACCOUNT_ACTIVATED",
            entity_type="User",
            entity_id=str(target.id),
            request=request,
            metadata={"target_email": target.email},
        )
        return Response(
            {
                "id": str(target.id),
                "is_suspended": False,
                "is_active": True,
            }
        )
