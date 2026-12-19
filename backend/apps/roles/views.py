from django.contrib.auth import get_user_model
from django.db import transaction
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.services import record_audit_event
from .constants import ROLE_ADMINISTRATOR
from .models import Role, UserRole
from .permissions import (
    IsActiveNotSuspended,
    IsAdministrator,
    IsAdminOrSupport,
    IsEditorialStaff,
)
from .serializers import (
    AdminUserSummarySerializer,
    AssignRoleSerializer,
    RoleSerializer,
    UserRoleAssignmentResponseSerializer,
)

User = get_user_model()


class RoleListView(APIView):
    """List system roles and permissions (Administrator only)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(tags=["RBAC Administration"], summary="List roles", responses={200: RoleSerializer(many=True)})
    def get(self, request):
        roles = Role.objects.prefetch_related("permissions").all()
        return Response(RoleSerializer(roles, many=True).data)


class AdminUserListView(APIView):
    """List users for administrative management or support troubleshooting."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrSupport]

    @extend_schema(
        tags=["RBAC Administration"],
        summary="List users",
        description="Accessible by Administrator and Support roles. Excludes sensitive credentials.",
        responses={200: AdminUserSummarySerializer(many=True)},
    )
    def get(self, request):
        users = User.objects.prefetch_related("user_roles__role").order_by("-created_at")[:100]
        data = [
            {
                "id": u.id,
                "email": u.email,
                "is_active": u.is_active,
                "is_email_verified": u.is_email_verified,
                "is_suspended": u.is_suspended,
                "roles": [ur.role.code for ur in u.user_roles.all()],
                "created_at": u.created_at,
                "last_login": u.last_login,
            }
            for u in users
        ]
        return Response(AdminUserSummarySerializer(data, many=True).data)


class AssignUserRoleView(APIView):
    """Assign a role to a user (Administrator only, audit logged)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(
        tags=["RBAC Administration"],
        summary="Assign role to user",
        request=AssignRoleSerializer,
        responses={201: UserRoleAssignmentResponseSerializer},
    )
    @transaction.atomic
    def post(self, request, user_id):
        target_user = get_object_or_404(User, id=user_id)
        serializer = AssignRoleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        role_code = serializer.validated_data["role_code"].upper()
        reason = serializer.validated_data.get("reason", "")
        role = get_object_or_404(Role, code=role_code)

        assignment, created = UserRole.objects.get_or_create(
            user=target_user,
            role=role,
            defaults={"assigned_by": request.user},
        )
        if not created:
            return Response(
                {"error": {"code": "already_assigned", "message": "User already holds this role.", "details": {}}},
                status=status.HTTP_409_CONFLICT,
            )

        record_audit_event(
            action="ROLE_ASSIGNED",
            entity_type="User",
            entity_id=str(target_user.id),
            request=request,
            reason=reason,
            metadata={"role_code": role.code, "target_email": target_user.email},
        )
        return Response(
            UserRoleAssignmentResponseSerializer(assignment).data,
            status=status.HTTP_201_CREATED,
        )


class RevokeUserRoleView(APIView):
    """Revoke a role from a user (Administrator only, prevents self-lockout)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(
        tags=["RBAC Administration"],
        summary="Revoke role from user",
        responses={204: None},
    )
    @transaction.atomic
    def delete(self, request, user_id, role_code):
        target_user = get_object_or_404(User, id=user_id)
        normalized_code = role_code.upper()

        if target_user.id == request.user.id and normalized_code == ROLE_ADMINISTRATOR:
            return Response(
                {
                    "error": {
                        "code": "self_demotion_blocked",
                        "message": "Administrators cannot revoke their own ADMINISTRATOR role.",
                        "details": {},
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        assignment = get_object_or_404(
            UserRole, user=target_user, role__code=normalized_code
        )
        assignment.delete()

        record_audit_event(
            action="ROLE_REVOKED",
            entity_type="User",
            entity_id=str(target_user.id),
            request=request,
            metadata={"role_code": normalized_code, "target_email": target_user.email},
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class PlatformConfigView(APIView):
    """Restricted platform & diagnostic configuration endpoint (Administrator ONLY)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(
        tags=["RBAC Administration"],
        summary="Restricted platform configuration",
        description=(
            "Strictly restricted to ADMINISTRATOR role. Support, Content Editor, "
            "Reviewer, and Candidate roles receive 403 Forbidden."
        ),
    )
    def get(self, request):
        from django.conf import settings

        return Response(
            {
                "environment": "production" if not settings.DEBUG else "development",
                "terms_version": settings.TERMS_VERSION,
                "privacy_version": settings.PRIVACY_VERSION,
                "jwt_access_minutes": int(
                    settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds() // 60
                ),
                "jwt_refresh_days": settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].days,
                "diagnostic_engine_status": "reserved_for_future_phase",
            }
        )


class ContentWorkspaceStatusView(APIView):
    """Editorial RBAC boundary endpoint (Administrator, Content Editor, Reviewer)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]

    @extend_schema(
        tags=["RBAC Administration"],
        summary="Editorial workspace status",
        description="Placeholder status endpoint verifying Editorial RBAC boundaries.",
    )
    def get(self, request):
        roles = list(request.user.user_roles.values_list("role__code", flat=True))
        return Response(
            {
                "workspace": "editorial",
                "status": "phase_1_foundation_only",
                "active_roles": roles,
            }
        )
