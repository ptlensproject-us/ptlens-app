import logging
from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.db import IntegrityError
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.audit.services import record_audit_event
from apps.candidates.models import CandidateProfile
from apps.roles.permissions import IsActiveNotSuspended
from .models import EmailVerificationToken, PasswordResetToken, UserProfile
from .serializers import (
    AuthTokenResponseSerializer,
    ChangePasswordSerializer,
    CurrentUserSerializer,
    ForgotPasswordSerializer,
    LoginSerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    ResetPasswordSerializer,
    VerifyEmailSerializer,
)
from .services import (
    clear_refresh_cookie,
    send_password_reset_email,
    send_verification_email,
    set_refresh_cookie,
)
from .throttles import (
    LoginRateThrottle,
    PasswordActionRateThrottle,
    RegisterRateThrottle,
    VerificationRateThrottle,
)

User = get_user_model()
logger = logging.getLogger(__name__)


class RegisterView(APIView):
    """Public candidate registration endpoint. Never creates privileged roles."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [RegisterRateThrottle]

    @extend_schema(
        tags=["Authentication"],
        summary="Register a new candidate account",
        request=RegisterSerializer,
        responses={201: AuthTokenResponseSerializer},
    )
    def post(self, request):
        serializer = RegisterSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        try:
            user = serializer.save()
        except IntegrityError:
            return Response(
                {
                    "error": {
                        "code": "email_exists",
                        "message": "An account with this email address already exists. Please sign in or use another email address.",
                        "details": {"email": ["An account with this email already exists."]},
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            send_verification_email(user)
        except Exception as exc:
            logger.warning("Verification email delivery failed for user %s: %s", user.id, exc)

        record_audit_event(
            action="USER_REGISTERED",
            entity_type="User",
            entity_id=str(user.id),
            actor=user,
            request=request,
            metadata={"email": user.email, "role": "CANDIDATE"},
        )

        refresh = RefreshToken.for_user(user)
        response = Response(
            {
                "access": str(refresh.access_token),
                "user": CurrentUserSerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )
        set_refresh_cookie(response, str(refresh))
        return response


class LoginView(APIView):
    """Authenticate with email and password, returning short-lived access JWT + HttpOnly refresh cookie."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [LoginRateThrottle]

    @extend_schema(
        tags=["Authentication"],
        summary="Login with email and password",
        request=LoginSerializer,
        responses={200: AuthTokenResponseSerializer},
    )
    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]

        refresh = RefreshToken.for_user(user)
        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])

        record_audit_event(
            action="USER_LOGIN",
            entity_type="User",
            entity_id=str(user.id),
            actor=user,
            request=request,
        )

        response = Response(
            {
                "access": str(refresh.access_token),
                "user": CurrentUserSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )
        set_refresh_cookie(response, str(refresh))
        return response


class RefreshTokenView(APIView):
    """Rotate refresh token from HttpOnly cookie (or request body for API clients)."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(
        tags=["Authentication"],
        summary="Refresh access token",
        responses={200: AuthTokenResponseSerializer},
    )
    def post(self, request):
        raw_refresh = request.COOKIES.get(settings.AUTH_COOKIE_NAME) or request.data.get("refresh")
        if not raw_refresh:
            return Response(
                {
                    "error": {
                        "code": "refresh_token_missing",
                        "message": "No refresh token was provided.",
                        "details": {},
                    }
                },
                status=status.HTTP_401_UNAUTHORIZED,
            )

        try:
            old_refresh = RefreshToken(raw_refresh)
            user_id = old_refresh.payload.get("user_id")
            user = User.objects.filter(id=user_id, is_active=True, is_suspended=False).first()
            if not user:
                raise TokenError("User is inactive or suspended.")

            # Rotate & blacklist old token
            if settings.SIMPLE_JWT.get("ROTATE_REFRESH_TOKENS", True):
                old_refresh.blacklist()
            new_refresh = RefreshToken.for_user(user)
            access_token = str(new_refresh.access_token)
        except TokenError:
            response = Response(
                {
                    "error": {
                        "code": "invalid_refresh_token",
                        "message": "Refresh token is invalid or expired.",
                        "details": {},
                    }
                },
                status=status.HTTP_401_UNAUTHORIZED,
            )
            clear_refresh_cookie(response)
            return response

        response = Response(
            {
                "access": access_token,
                "user": CurrentUserSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )
        set_refresh_cookie(response, str(new_refresh))
        return response


class LogoutView(APIView):
    """Blacklist active refresh token and clear HttpOnly auth cookie."""

    permission_classes = [AllowAny]

    @extend_schema(
        tags=["Authentication"],
        summary="Logout and invalidate refresh token",
        responses={200: {"type": "object", "properties": {"detail": {"type": "string"}}}},
    )
    def post(self, request):
        raw_refresh = request.COOKIES.get(settings.AUTH_COOKIE_NAME) or request.data.get("refresh")
        if raw_refresh:
            try:
                token = RefreshToken(raw_refresh)
                token.blacklist()
            except TokenError:
                pass

        if request.user and request.user.is_authenticated:
            record_audit_event(
                action="USER_LOGOUT",
                entity_type="User",
                entity_id=str(request.user.id),
                request=request,
            )

        response = Response({"detail": "Signed out successfully."}, status=status.HTTP_200_OK)
        clear_refresh_cookie(response)
        return response


class CurrentUserView(APIView):
    """Retrieve the authenticated user's profile, roles, and permissions."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(
        tags=["Authentication"],
        summary="Get current authenticated user",
        responses={200: CurrentUserSerializer},
    )
    def get(self, request):
        user = (
            User.objects.select_related("profile", "candidate_profile")
            .prefetch_related("user_roles__role__permissions")
            .get(id=request.user.id)
        )
        return Response(CurrentUserSerializer(user).data)


class ProfileUpdateView(APIView):
    """Update the authenticated user's profile and optional candidate fields."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(
        tags=["Profile"],
        summary="Update current user profile",
        request=ProfileUpdateSerializer,
        responses={200: CurrentUserSerializer},
    )
    def patch(self, request):
        serializer = ProfileUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        profile_fields = [
            "first_name",
            "last_name",
            "display_name",
            "phone_number",
            "timezone",
            "locale",
        ]
        updated_profile_fields = []
        for field in profile_fields:
            if field in data:
                setattr(profile, field, data[field])
                updated_profile_fields.append(field)
        if updated_profile_fields:
            profile.save(update_fields=updated_profile_fields + ["updated_at"])

        candidate_fields = [
            "target_exam_name",
            "target_exam_date",
            "preferred_study_timezone",
        ]
        if any(f in data for f in candidate_fields):
            candidate_profile, _ = CandidateProfile.objects.get_or_create(user=request.user)
            updated_cand = []
            for field in candidate_fields:
                if field in data:
                    setattr(candidate_profile, field, data[field])
                    updated_cand.append(field)
            if candidate_profile.target_exam_name:
                candidate_profile.onboarding_completed = True
                updated_cand.append("onboarding_completed")
            candidate_profile.save(update_fields=list(set(updated_cand)) + ["updated_at"])

        record_audit_event(
            action="PROFILE_UPDATED",
            entity_type="UserProfile",
            entity_id=str(request.user.id),
            request=request,
            metadata={"fields": list(data.keys())},
        )

        refreshed = (
            User.objects.select_related("profile", "candidate_profile")
            .prefetch_related("user_roles__role__permissions")
            .get(id=request.user.id)
        )
        return Response(CurrentUserSerializer(refreshed).data)


class ChangePasswordView(APIView):
    """Change password for an authenticated user."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]
    throttle_classes = [PasswordActionRateThrottle]

    @extend_schema(
        tags=["Authentication"],
        summary="Change current user password",
        request=ChangePasswordSerializer,
    )
    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)

        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password", "updated_at"])

        record_audit_event(
            action="PASSWORD_CHANGED",
            entity_type="User",
            entity_id=str(request.user.id),
            request=request,
        )
        return Response({"detail": "Password updated successfully."}, status=status.HTTP_200_OK)


class ForgotPasswordView(APIView):
    """Request a password reset email without leaking whether the email exists."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [PasswordActionRateThrottle]

    @extend_schema(
        tags=["Authentication"],
        summary="Request password reset link",
        request=ForgotPasswordSerializer,
    )
    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip().lower()

        user = User.objects.filter(email=email, is_active=True, is_suspended=False).first()
        if user:
            send_password_reset_email(user)
            record_audit_event(
                action="PASSWORD_RESET_REQUESTED",
                entity_type="User",
                entity_id=str(user.id),
                actor=user,
                request=request,
            )

        return Response(
            {
                "detail": (
                    "If an account exists for that email address, a password reset "
                    "link has been sent."
                )
            },
            status=status.HTTP_200_OK,
        )


class ResetPasswordView(APIView):
    """Reset password using a valid single-use token."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [PasswordActionRateThrottle]

    @extend_schema(
        tags=["Authentication"],
        summary="Reset password with token",
        request=ResetPasswordSerializer,
    )
    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        token_obj = PasswordResetToken.find_valid(serializer.validated_data["token"])
        if not token_obj:
            return Response(
                {
                    "error": {
                        "code": "invalid_reset_token",
                        "message": "This password reset link is invalid or has expired.",
                        "details": {},
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = token_obj.user
        validate_password(serializer.validated_data["new_password"], user=user)
        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password", "updated_at"])
        token_obj.mark_used()

        record_audit_event(
            action="PASSWORD_RESET_COMPLETED",
            entity_type="User",
            entity_id=str(user.id),
            actor=user,
            request=request,
        )
        return Response({"detail": "Your password has been reset. You can now sign in."})


class VerifyEmailView(APIView):
    """Verify user email address using a single-use token."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(
        tags=["Authentication"],
        summary="Verify email address",
        request=VerifyEmailSerializer,
    )
    def post(self, request):
        serializer = VerifyEmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        token_obj = EmailVerificationToken.find_valid(serializer.validated_data["token"])
        if not token_obj:
            return Response(
                {
                    "error": {
                        "code": "invalid_verification_token",
                        "message": "This verification link is invalid or has expired.",
                        "details": {},
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = token_obj.user
        user.is_email_verified = True
        user.email_verified_at = timezone.now()
        user.save(update_fields=["is_email_verified", "email_verified_at", "updated_at"])
        token_obj.mark_used()

        record_audit_event(
            action="EMAIL_VERIFIED",
            entity_type="User",
            entity_id=str(user.id),
            actor=user,
            request=request,
        )
        return Response({"detail": "Your email address has been verified."})


class ResendVerificationView(APIView):
    """Resend email verification link for the authenticated user."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]
    throttle_classes = [VerificationRateThrottle]

    @extend_schema(
        tags=["Authentication"],
        summary="Resend email verification link",
    )
    def post(self, request):
        if request.user.is_email_verified:
            return Response({"detail": "Your email address is already verified."})

        send_verification_email(request.user)
        return Response({"detail": "Verification email sent. Check your inbox (or server console in dev)."})
