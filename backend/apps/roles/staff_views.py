import logging

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import PasswordResetToken, UserProfile
from apps.audit.services import record_audit_event
from apps.roles.constants import (
    ROLE_ADMINISTRATOR,
    ROLE_CONTENT_EDITOR,
    ROLE_REVIEWER,
    ROLE_SUPPORT,
)
from apps.roles.models import Role, UserRole
from apps.roles.permissions import IsActiveNotSuspended, IsAdministrator

logger = logging.getLogger(__name__)
User = get_user_model()

STAFF_ROLE_CODES = {
    ROLE_CONTENT_EDITOR,
    ROLE_REVIEWER,
    ROLE_SUPPORT,
}

STAFF_ROLE_LABELS = {
    ROLE_CONTENT_EDITOR: "Content Editor",
    ROLE_REVIEWER: "Reviewer",
    ROLE_SUPPORT: "Support",
}


def _blacklist_user_refresh_tokens(user) -> int:
    """Revoke all outstanding SimpleJWT refresh tokens for a user."""
    revoked = 0
    try:
        from rest_framework_simplejwt.token_blacklist.models import (
            BlacklistedToken,
            OutstandingToken,
        )

        tokens = OutstandingToken.objects.filter(user=user)
        for token in tokens:
            _, created = BlacklistedToken.objects.get_or_create(token=token)
            if created:
                revoked += 1
    except Exception:
        logger.exception("Failed to blacklist refresh tokens for user_id=%s", user.id)
    return revoked


def _send_staff_invitation(user, role_label: str) -> bool:
    """Issue a single-use password-setup token and dispatch an invitation email."""
    _, raw_token = PasswordResetToken.issue(user, ttl_hours=48)
    setup_url = f"{settings.FRONTEND_URL.rstrip('/')}/reset-password?token={raw_token}"
    subject = "You have been invited to PTLens"
    body = (
        f"Hello,\n\n"
        f"An administrator has created a PTLens staff account for you with the role: {role_label}.\n\n"
        f"Use the secure single-use link below to set your password and activate your access:\n"
        f"{setup_url}\n\n"
        f"This link expires in 48 hours. If you were not expecting this invitation, please ignore this email."
    )
    try:
        send_mail(
            subject=subject,
            message=body,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=False,
        )
        return True
    except Exception:
        logger.exception("Failed to send staff invitation email to user_id=%s", user.id)
        return False


def _serialize_staff(user) -> dict:
    profile = getattr(user, "profile", None)
    first_name = (profile.first_name if profile else "") or ""
    last_name = (profile.last_name if profile else "") or ""
    full_name = f"{first_name} {last_name}".strip() or (profile.display_name if profile else "") or user.email
    role_codes = [ur.role.code for ur in user.user_roles.all()]
    staff_role = next((code for code in role_codes if code in STAFF_ROLE_CODES), role_codes[0] if role_codes else "")
    is_active_account = bool(user.is_active and not user.is_suspended)

    return {
        "id": str(user.id),
        "staff_id": f"STF-{str(user.id).replace('-', '')[:8].upper()}",
        "email": user.email,
        "first_name": first_name,
        "last_name": last_name,
        "full_name": full_name,
        "role": staff_role,
        "role_name": STAFF_ROLE_LABELS.get(staff_role, staff_role),
        "roles": role_codes,
        "status": "ACTIVE" if is_active_account else "INACTIVE",
        "is_active": user.is_active,
        "is_suspended": user.is_suspended,
        "suspended_at": user.suspended_at.isoformat() if user.suspended_at else None,
        "suspension_reason": user.suspension_reason or "",
        "is_email_verified": user.is_email_verified,
        "password_setup_pending": not user.has_usable_password(),
        "created_at": user.created_at.isoformat(),
        "updated_at": user.updated_at.isoformat(),
        "last_login": user.last_login.isoformat() if user.last_login else None,
    }


def _staff_queryset():
    return (
        User.objects.filter(user_roles__role__code__in=STAFF_ROLE_CODES)
        .exclude(user_roles__role__code=ROLE_ADMINISTRATOR)
        .select_related("profile")
        .prefetch_related("user_roles__role")
        .distinct()
    )


class StaffCreateSerializer(serializers.Serializer):
    first_name = serializers.CharField(required=True, min_length=1, max_length=100, trim_whitespace=True)
    last_name = serializers.CharField(required=False, allow_blank=True, default="", max_length=100, trim_whitespace=True)
    email = serializers.EmailField(required=True, max_length=254)
    role = serializers.CharField(required=True)
    is_active = serializers.BooleanField(required=False, default=True)
    send_invitation = serializers.BooleanField(required=False, default=True)
    password = serializers.CharField(
        required=False,
        allow_blank=True,
        write_only=True,
        trim_whitespace=False,
        style={"input_type": "password"},
    )
    confirm_password = serializers.CharField(
        required=False,
        allow_blank=True,
        write_only=True,
        trim_whitespace=False,
        style={"input_type": "password"},
    )

    def validate_email(self, value: str) -> str:
        normalized = value.strip().lower()
        if User.objects.filter(email=normalized).exists():
            raise serializers.ValidationError("An account with this email address already exists.")
        return normalized

    def validate_role(self, value: str) -> str:
        code = value.strip().upper()
        if code not in STAFF_ROLE_CODES:
            raise serializers.ValidationError(
                "Invalid staff role. Only CONTENT_EDITOR, REVIEWER, or SUPPORT may be assigned here."
            )
        return code

    def validate(self, attrs):
        send_invitation = attrs.get("send_invitation", True)
        password = attrs.get("password") or ""
        confirm_password = attrs.get("confirm_password") or ""

        if send_invitation:
            if password or confirm_password:
                raise serializers.ValidationError(
                    {
                        "password": (
                            "Do not provide a password when using the invitation email workflow."
                        )
                    }
                )
            attrs.pop("password", None)
            attrs.pop("confirm_password", None)
            return attrs

        # Direct password creation mode
        errors: dict[str, str] = {}
        if not password:
            errors["password"] = "Password is required."
        if not confirm_password:
            errors["confirm_password"] = "Please confirm the password."
        if errors:
            raise serializers.ValidationError(errors)

        if password != confirm_password:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})

        temp_user = User(email=attrs.get("email", ""))
        try:
            validate_password(password, user=temp_user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)})

        return attrs


class StaffUpdateSerializer(serializers.Serializer):
    first_name = serializers.CharField(required=False, min_length=1, max_length=100, trim_whitespace=True)
    last_name = serializers.CharField(required=False, allow_blank=True, max_length=100, trim_whitespace=True)
    email = serializers.EmailField(required=False, max_length=254)
    role = serializers.CharField(required=False)
    is_active = serializers.BooleanField(required=False)

    def validate_role(self, value: str) -> str:
        code = value.strip().upper()
        if code not in STAFF_ROLE_CODES:
            raise serializers.ValidationError(
                "Invalid staff role. Only CONTENT_EDITOR, REVIEWER, or SUPPORT may be assigned here."
            )
        return code


class StaffDeactivateSerializer(serializers.Serializer):
    reason = serializers.CharField(
        required=False,
        allow_blank=True,
        default="Deactivated by administrator",
        max_length=500,
        trim_whitespace=True,
    )


def _get_manageable_staff_or_error(request_user, user_id):
    """Fetch a staff user, blocking self-modification and ADMINISTRATOR accounts."""
    target = get_object_or_404(
        User.objects.select_related("profile").prefetch_related("user_roles__role"),
        id=user_id,
    )
    if target.id == request_user.id:
        return None, Response(
            {
                "error": {
                    "code": "self_action_blocked",
                    "message": "Administrators cannot modify or delete their own account from Team Management.",
                    "details": {},
                }
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    role_codes = set(target.user_roles.values_list("role__code", flat=True))
    if ROLE_ADMINISTRATOR in role_codes or target.is_superuser:
        return None, Response(
            {
                "error": {
                    "code": "admin_account_protected",
                    "message": "Administrator accounts cannot be modified or deleted through Team Management.",
                    "details": {},
                }
            },
            status=status.HTTP_403_FORBIDDEN,
        )

    if not (role_codes & STAFF_ROLE_CODES):
        return None, Response(
            {
                "error": {
                    "code": "not_a_staff_account",
                    "message": "The requested account is not a staff member (Content Editor, Reviewer, or Support).",
                    "details": {},
                }
            },
            status=status.HTTP_404_NOT_FOUND,
        )

    return target, None


class StaffStatisticsView(APIView):
    """Real PostgreSQL summary metrics for staff accounts (Administrator only)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(
        tags=["Team & Role Management"],
        summary="Get staff account statistics and role distribution",
    )
    def get(self, request):
        base_qs = _staff_queryset()
        total_staff = base_qs.count()
        active_staff = base_qs.filter(is_active=True, is_suspended=False).count()
        inactive_staff = total_staff - active_staff

        role_distribution = []
        for code in (ROLE_CONTENT_EDITOR, ROLE_REVIEWER, ROLE_SUPPORT):
            role_qs = base_qs.filter(user_roles__role__code=code)
            role_distribution.append(
                {
                    "role": code,
                    "name": STAFF_ROLE_LABELS[code],
                    "count": role_qs.count(),
                    "active_count": role_qs.filter(is_active=True, is_suspended=False).count(),
                }
            )

        return Response(
            {
                "total_staff": total_staff,
                "active_staff": active_staff,
                "inactive_staff": inactive_staff,
                "role_distribution": role_distribution,
            }
        )


class StaffListCreateView(APIView):
    """List and create PTLens staff accounts (CONTENT_EDITOR, REVIEWER, SUPPORT)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(
        tags=["Team & Role Management"],
        summary="List staff accounts with search, filters, sorting, and pagination",
        parameters=[
            OpenApiParameter(name="search", type=str, required=False),
            OpenApiParameter(name="role", type=str, required=False),
            OpenApiParameter(name="status", type=str, required=False, description="active | inactive"),
            OpenApiParameter(name="ordering", type=str, required=False),
            OpenApiParameter(name="page", type=int, required=False),
            OpenApiParameter(name="page_size", type=int, required=False),
        ],
    )
    def get(self, request):
        qs = _staff_queryset()

        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(email__icontains=search)
                | Q(profile__first_name__icontains=search)
                | Q(profile__last_name__icontains=search)
                | Q(profile__display_name__icontains=search)
            )

        role_filter = (request.query_params.get("role") or "").strip().upper()
        if role_filter in STAFF_ROLE_CODES:
            qs = qs.filter(user_roles__role__code=role_filter)

        status_filter = (request.query_params.get("status") or "").strip().lower()
        if status_filter == "active":
            qs = qs.filter(is_active=True, is_suspended=False)
        elif status_filter == "inactive":
            qs = qs.filter(Q(is_active=False) | Q(is_suspended=True))

        ordering = (request.query_params.get("ordering") or "-created_at").strip()
        allowed_orders = {
            "created_at": "created_at",
            "-created_at": "-created_at",
            "email": "email",
            "-email": "-email",
            "last_login": "last_login",
            "-last_login": "-last_login",
            "name": "profile__first_name",
            "-name": "-profile__first_name",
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

        return Response(
            {
                "count": total_count,
                "page": page,
                "page_size": page_size,
                "results": [_serialize_staff(u) for u in items],
            }
        )

    @extend_schema(
        tags=["Team & Role Management"],
        summary="Create a staff account (CONTENT_EDITOR, REVIEWER, or SUPPORT)",
        request=StaffCreateSerializer,
    )
    def post(self, request):
        serializer = StaffCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        role_code = data["role"]
        role = Role.objects.filter(code=role_code).first()
        if not role:
            return Response(
                {
                    "error": {
                        "code": "role_not_seeded",
                        "message": f"System role '{role_code}' is not configured in the database.",
                        "details": {},
                    }
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        is_active = data.get("is_active", True)
        send_invitation = data.get("send_invitation", True)
        initial_password = None if send_invitation else data.get("password")
        first_name = data["first_name"]
        last_name = data.get("last_name", "")
        display_name = f"{first_name} {last_name}".strip()

        try:
            with transaction.atomic():
                user = User.objects.create_user(
                    email=data["email"],
                    password=initial_password,
                    is_active=is_active,
                    is_suspended=not is_active,
                    suspended_at=None if is_active else timezone.now(),
                    suspension_reason="" if is_active else "Created in inactive state by administrator",
                )
                UserProfile.objects.create(
                    user=user,
                    first_name=first_name,
                    last_name=last_name,
                    display_name=display_name,
                )
                UserRole.objects.create(
                    user=user,
                    role=role,
                    assigned_by=request.user,
                )

                record_audit_event(
                    action="STAFF_CREATED",
                    entity_type="User",
                    entity_id=str(user.id),
                    request=request,
                    metadata={
                        "target_email": user.email,
                        "role": role_code,
                        "is_active": is_active,
                        "onboarding_mode": "INVITATION" if send_invitation else "DIRECT_PASSWORD",
                    },
                )
        except IntegrityError:
            return Response(
                {
                    "error": {
                        "code": "duplicate_email",
                        "message": "An account with this email address already exists.",
                        "details": {"email": ["This email address is already registered."]},
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        invitation_sent = False
        invitation_status = "NOT_APPLICABLE"
        if send_invitation and is_active:
            invitation_sent = _send_staff_invitation(user, STAFF_ROLE_LABELS.get(role_code, role_code))
            invitation_status = "SENT" if invitation_sent else "FAILED"
            record_audit_event(
                action="STAFF_INVITATION_SENT",
                entity_type="User",
                entity_id=str(user.id),
                request=request,
                metadata={
                    "target_email": user.email,
                    "role": role_code,
                    "email_dispatched": invitation_sent,
                },
            )
        elif send_invitation and not is_active:
            invitation_status = "DEFERRED_INACTIVE"

        refreshed = (
            User.objects.select_related("profile")
            .prefetch_related("user_roles__role")
            .get(id=user.id)
        )
        payload = _serialize_staff(refreshed)
        payload["invitation_sent"] = invitation_sent
        payload["invitation_status"] = invitation_status
        return Response(payload, status=status.HTTP_201_CREATED)


class StaffDetailUpdateDeleteView(APIView):
    """Retrieve, edit, or safely archive a staff account (Administrator only)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(
        tags=["Team & Role Management"],
        summary="Get staff account details",
    )
    def get(self, request, user_id):
        target = get_object_or_404(_staff_queryset(), id=user_id)
        return Response(_serialize_staff(target))

    @extend_schema(
        tags=["Team & Role Management"],
        summary="Update staff account details or role",
        request=StaffUpdateSerializer,
    )
    @transaction.atomic
    def patch(self, request, user_id):
        target, err = _get_manageable_staff_or_error(request.user, user_id)
        if err:
            return err

        serializer = StaffUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        changes: dict[str, object] = {}
        tokens_revoked = 0

        if "email" in data:
            new_email = data["email"].strip().lower()
            if new_email != target.email:
                if User.objects.filter(email=new_email).exclude(id=target.id).exists():
                    return Response(
                        {
                            "error": {
                                "code": "duplicate_email",
                                "message": "Another account already uses this email address.",
                                "details": {"email": ["This email address is already in use."]},
                            }
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                changes["email"] = {"old": target.email, "new": new_email}
                target.email = new_email
                target.is_email_verified = False
                target.email_verified_at = None

        profile, _ = UserProfile.objects.get_or_create(user=target)
        profile_updated = False
        if "first_name" in data and data["first_name"] != profile.first_name:
            changes["first_name"] = {"old": profile.first_name, "new": data["first_name"]}
            profile.first_name = data["first_name"]
            profile_updated = True
        if "last_name" in data and data["last_name"] != profile.last_name:
            changes["last_name"] = {"old": profile.last_name, "new": data["last_name"]}
            profile.last_name = data["last_name"]
            profile_updated = True
        if profile_updated:
            profile.display_name = f"{profile.first_name} {profile.last_name}".strip()
            profile.save(update_fields=["first_name", "last_name", "display_name", "updated_at"])

        if "is_active" in data:
            desired_active = bool(data["is_active"])
            currently_active = bool(target.is_active and not target.is_suspended)
            if desired_active != currently_active:
                changes["status"] = {
                    "old": "ACTIVE" if currently_active else "INACTIVE",
                    "new": "ACTIVE" if desired_active else "INACTIVE",
                }
                if desired_active:
                    target.is_active = True
                    target.is_suspended = False
                    target.suspended_at = None
                    target.suspension_reason = ""
                else:
                    target.is_active = False
                    target.is_suspended = True
                    target.suspended_at = timezone.now()
                    target.suspension_reason = "Deactivated via Team Management edit"
                    tokens_revoked += _blacklist_user_refresh_tokens(target)

        target.save()

        if "role" in data:
            new_role_code = data["role"]
            current_staff_roles = list(
                target.user_roles.filter(role__code__in=STAFF_ROLE_CODES).select_related("role")
            )
            old_role_code = current_staff_roles[0].role.code if current_staff_roles else None

            if new_role_code != old_role_code:
                new_role = Role.objects.filter(code=new_role_code).first()
                if not new_role:
                    return Response(
                        {
                            "error": {
                                "code": "role_not_seeded",
                                "message": f"System role '{new_role_code}' is not configured.",
                                "details": {},
                            }
                        },
                        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    )
                target.user_roles.filter(role__code__in=STAFF_ROLE_CODES).delete()
                UserRole.objects.create(
                    user=target,
                    role=new_role,
                    assigned_by=request.user,
                )
                tokens_revoked += _blacklist_user_refresh_tokens(target)
                changes["role"] = {"old": old_role_code, "new": new_role_code}

                record_audit_event(
                    action="STAFF_ROLE_CHANGED",
                    entity_type="User",
                    entity_id=str(target.id),
                    request=request,
                    metadata={
                        "target_email": target.email,
                        "old_role": old_role_code,
                        "new_role": new_role_code,
                        "refresh_tokens_revoked": tokens_revoked,
                    },
                )

        if changes:
            record_audit_event(
                action="STAFF_UPDATED",
                entity_type="User",
                entity_id=str(target.id),
                request=request,
                metadata={
                    "target_email": target.email,
                    "changes": changes,
                },
            )

        refreshed = (
            User.objects.select_related("profile")
            .prefetch_related("user_roles__role")
            .get(id=target.id)
        )
        return Response(_serialize_staff(refreshed))

    @extend_schema(
        tags=["Team & Role Management"],
        summary="Safely archive/deactivate a staff account while preserving history",
    )
    @transaction.atomic
    def delete(self, request, user_id):
        target, err = _get_manageable_staff_or_error(request.user, user_id)
        if err:
            return err

        previous_roles = list(target.user_roles.values_list("role__code", flat=True))
        target.is_active = False
        target.is_suspended = True
        target.suspended_at = timezone.now()
        target.suspension_reason = "Archived/deleted by administrator"
        target.save(
            update_fields=[
                "is_active",
                "is_suspended",
                "suspended_at",
                "suspension_reason",
                "updated_at",
            ]
        )

        tokens_revoked = _blacklist_user_refresh_tokens(target)

        record_audit_event(
            action="STAFF_DELETED",
            entity_type="User",
            entity_id=str(target.id),
            request=request,
            reason="Archived/deleted by administrator",
            metadata={
                "target_email": target.email,
                "previous_roles": previous_roles,
                "deletion_mode": "soft_archive",
                "refresh_tokens_revoked": tokens_revoked,
            },
        )
        return Response(
            {
                "id": str(target.id),
                "archived": True,
                "status": "INACTIVE",
                "detail": (
                    f"{target.email} has been archived and deactivated. "
                    "Historical content, review activity, and audit records are preserved."
                ),
            }
        )


class StaffDeactivateView(APIView):
    """Deactivate a staff account and revoke outstanding refresh tokens."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(
        tags=["Team & Role Management"],
        summary="Deactivate a staff account",
        request=StaffDeactivateSerializer,
    )
    @transaction.atomic
    def post(self, request, user_id):
        target, err = _get_manageable_staff_or_error(request.user, user_id)
        if err:
            return err

        serializer = StaffDeactivateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reason = serializer.validated_data.get("reason") or "Deactivated by administrator"

        target.is_active = False
        target.is_suspended = True
        target.suspended_at = timezone.now()
        target.suspension_reason = reason
        target.save(
            update_fields=[
                "is_active",
                "is_suspended",
                "suspended_at",
                "suspension_reason",
                "updated_at",
            ]
        )
        tokens_revoked = _blacklist_user_refresh_tokens(target)

        record_audit_event(
            action="STAFF_DEACTIVATED",
            entity_type="User",
            entity_id=str(target.id),
            request=request,
            reason=reason,
            metadata={
                "target_email": target.email,
                "refresh_tokens_revoked": tokens_revoked,
            },
        )
        refreshed = (
            User.objects.select_related("profile")
            .prefetch_related("user_roles__role")
            .get(id=target.id)
        )
        return Response(_serialize_staff(refreshed))


class StaffReactivateView(APIView):
    """Reactivate a previously deactivated staff account."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(
        tags=["Team & Role Management"],
        summary="Reactivate a deactivated staff account",
    )
    @transaction.atomic
    def post(self, request, user_id):
        target, err = _get_manageable_staff_or_error(request.user, user_id)
        if err:
            return err

        target.is_active = True
        target.is_suspended = False
        target.suspended_at = None
        target.suspension_reason = ""
        target.save(
            update_fields=[
                "is_active",
                "is_suspended",
                "suspended_at",
                "suspension_reason",
                "updated_at",
            ]
        )

        record_audit_event(
            action="STAFF_REACTIVATED",
            entity_type="User",
            entity_id=str(target.id),
            request=request,
            metadata={"target_email": target.email},
        )
        refreshed = (
            User.objects.select_related("profile")
            .prefetch_related("user_roles__role")
            .get(id=target.id)
        )
        return Response(_serialize_staff(refreshed))


class StaffResendInvitationView(APIView):
    """Invalidate previous unused setup tokens and send a fresh staff invitation email."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(
        tags=["Team & Role Management"],
        summary="Resend single-use password setup invitation to a staff member",
    )
    def post(self, request, user_id):
        target, err = _get_manageable_staff_or_error(request.user, user_id)
        if err:
            return err

        if not target.is_active or target.is_suspended:
            return Response(
                {
                    "error": {
                        "code": "staff_inactive",
                        "message": "Reactivate the staff account before sending an invitation.",
                        "details": {},
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if target.has_usable_password():
            return Response(
                {
                    "error": {
                        "code": "password_already_set",
                        "message": "This staff member has already completed password setup.",
                        "details": {},
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Invalidate any older unused setup tokens so only the latest link works
        PasswordResetToken.objects.filter(user=target, used_at__isnull=True).update(
            used_at=timezone.now()
        )

        role_codes = list(target.user_roles.values_list("role__code", flat=True))
        staff_role = next((code for code in role_codes if code in STAFF_ROLE_CODES), "")
        invitation_sent = _send_staff_invitation(
            target, STAFF_ROLE_LABELS.get(staff_role, staff_role)
        )

        record_audit_event(
            action="STAFF_INVITATION_SENT",
            entity_type="User",
            entity_id=str(target.id),
            request=request,
            metadata={
                "target_email": target.email,
                "role": staff_role,
                "email_dispatched": invitation_sent,
                "resend": True,
            },
        )

        if not invitation_sent:
            return Response(
                {
                    "error": {
                        "code": "email_delivery_failed",
                        "message": (
                            "A fresh invitation token was created, but email delivery failed. "
                            "Check the configured email provider and retry."
                        ),
                        "details": {},
                    }
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return Response(
            {
                "id": str(target.id),
                "invitation_sent": True,
                "invitation_status": "SENT",
                "detail": f"A new password setup invitation was sent to {target.email}.",
            }
        )
