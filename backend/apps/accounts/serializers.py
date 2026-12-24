from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from rest_framework import serializers

from apps.candidates.models import CandidateProfile
from apps.common.utils import get_client_ip, get_user_agent
from apps.roles.constants import ROLE_CANDIDATE
from apps.roles.models import Role, UserRole
from .models import UserConsent, UserProfile

User = get_user_model()


class UserProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserProfile
        fields = [
            "first_name",
            "last_name",
            "display_name",
            "phone_number",
            "timezone",
            "locale",
            "updated_at",
        ]
        read_only_fields = ["updated_at"]


class CandidateProfileSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = CandidateProfile
        fields = [
            "target_exam_name",
            "target_exam_date",
            "cohort_label",
            "preferred_study_timezone",
            "onboarding_completed",
        ]


class CurrentUserSerializer(serializers.ModelSerializer):
    profile = UserProfileSerializer(read_only=True)
    candidate_profile = CandidateProfileSummarySerializer(read_only=True)
    roles = serializers.SerializerMethodField()
    primary_role = serializers.SerializerMethodField()
    permissions = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "is_active",
            "is_email_verified",
            "email_verified_at",
            "is_suspended",
            "last_login",
            "created_at",
            "updated_at",
            "profile",
            "candidate_profile",
            "roles",
            "primary_role",
            "permissions",
        ]
        read_only_fields = fields

    def get_roles(self, obj) -> list[str]:
        return obj.role_codes

    def get_primary_role(self, obj) -> str | None:
        codes = obj.role_codes
        for priority in ("ADMINISTRATOR", "CONTENT_EDITOR", "REVIEWER", "SUPPORT", "CANDIDATE"):
            if priority in codes:
                return priority
        return None

    def get_permissions(self, obj) -> list[str]:
        return obj.permission_codes


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(write_only=True, min_length=10, style={"input_type": "password"})
    password_confirm = serializers.CharField(write_only=True, style={"input_type": "password"})
    first_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    last_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    terms_accepted = serializers.BooleanField()
    privacy_accepted = serializers.BooleanField()
    terms_version = serializers.CharField(max_length=50, required=False, allow_blank=True)
    privacy_version = serializers.CharField(max_length=50, required=False, allow_blank=True)

    def validate_email(self, value: str) -> str:
        normalized = value.strip().lower()
        if User.objects.filter(email=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return normalized

    def validate(self, attrs):
        if attrs["password"] != attrs["password_confirm"]:
            raise serializers.ValidationError({"password_confirm": "Passwords do not match."})
        if not attrs.get("terms_accepted"):
            raise serializers.ValidationError({"terms_accepted": "You must accept the Terms of Service."})
        if not attrs.get("privacy_accepted"):
            raise serializers.ValidationError({"privacy_accepted": "You must accept the Privacy Policy."})

        temp_user = User(email=attrs["email"])
        validate_password(attrs["password"], user=temp_user)
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        from django.conf import settings

        request = self.context.get("request")
        ip_address = get_client_ip(request)
        user_agent = get_user_agent(request)

        user = User.objects.create_user(
            email=validated_data["email"],
            password=validated_data["password"],
        )

        first_name = validated_data.get("first_name", "").strip()
        last_name = validated_data.get("last_name", "").strip()
        display_name = " ".join(part for part in [first_name, last_name] if part)

        UserProfile.objects.create(
            user=user,
            first_name=first_name,
            last_name=last_name,
            display_name=display_name,
        )

        # Public registration always assigns CANDIDATE role only (prevents privilege escalation)
        candidate_role, _ = Role.objects.get_or_create(
            code=ROLE_CANDIDATE,
            defaults={
                "name": "Candidate",
                "description": "Default candidate role.",
                "is_system": True,
            },
        )
        UserRole.objects.create(user=user, role=candidate_role)

        # Create lightweight candidate profile without forcing onboarding details
        CandidateProfile.objects.create(user=user)

        terms_version = validated_data.get("terms_version") or settings.TERMS_VERSION
        privacy_version = validated_data.get("privacy_version") or settings.PRIVACY_VERSION

        UserConsent.objects.create(
            user=user,
            consent_type=UserConsent.ConsentType.TERMS_OF_SERVICE,
            version=terms_version,
            ip_address=ip_address,
            user_agent=user_agent,
        )
        UserConsent.objects.create(
            user=user,
            consent_type=UserConsent.ConsentType.PRIVACY_POLICY,
            version=privacy_version,
            ip_address=ip_address,
            user_agent=user_agent,
        )
        return user


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, style={"input_type": "password"})

    def validate(self, attrs):
        email = attrs.get("email", "").strip().lower()
        password = attrs.get("password", "")
        request = self.context.get("request")

        user = authenticate(request=request, email=email, password=password)
        if not user:
            raise serializers.ValidationError("Invalid email or password.")
        if not user.is_active:
            raise serializers.ValidationError("This account is inactive.")
        if user.is_suspended:
            raise serializers.ValidationError("This account has been suspended. Please contact Support.")

        attrs["user"] = user
        return attrs


class ProfileUpdateSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=100, required=False, allow_blank=True)
    last_name = serializers.CharField(max_length=100, required=False, allow_blank=True)
    display_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    phone_number = serializers.CharField(max_length=30, required=False, allow_blank=True)
    timezone = serializers.CharField(max_length=64, required=False)
    locale = serializers.CharField(max_length=16, required=False)
    target_exam_name = serializers.CharField(max_length=160, required=False, allow_blank=True)
    target_exam_date = serializers.DateField(required=False, allow_null=True)
    preferred_study_timezone = serializers.CharField(max_length=64, required=False)


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=10)
    new_password_confirm = serializers.CharField(write_only=True)

    def validate(self, attrs):
        user = self.context["request"].user
        if not user.check_password(attrs["current_password"]):
            raise serializers.ValidationError({"current_password": "Current password is incorrect."})
        if attrs["new_password"] != attrs["new_password_confirm"]:
            raise serializers.ValidationError({"new_password_confirm": "New passwords do not match."})
        validate_password(attrs["new_password"], user=user)
        return attrs


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()


class ResetPasswordSerializer(serializers.Serializer):
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, min_length=10)
    new_password_confirm = serializers.CharField(write_only=True)

    def validate(self, attrs):
        if attrs["new_password"] != attrs["new_password_confirm"]:
            raise serializers.ValidationError({"new_password_confirm": "Passwords do not match."})
        return attrs


class VerifyEmailSerializer(serializers.Serializer):
    token = serializers.CharField()


class AuthTokenResponseSerializer(serializers.Serializer):
    access = serializers.CharField()
    user = CurrentUserSerializer()
