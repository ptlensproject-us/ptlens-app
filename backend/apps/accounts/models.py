import hashlib
import secrets
import uuid
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.models import (
    AbstractBaseUser,
    BaseUserManager,
    PermissionsMixin,
)
from django.db import models
from django.utils import timezone

from apps.common.models import TimeStampedUUIDModel


class UserManager(BaseUserManager):
    """Custom manager using email as the unique login identifier."""

    def create_user(self, email: str, password: str | None = None, **extra_fields):
        if not email:
            raise ValueError("An email address is required.")
        normalized_email = self.normalize_email(email).lower()
        extra_fields.setdefault("is_active", True)
        user = self.model(email=normalized_email, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email: str, password: str | None = None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)
        extra_fields.setdefault("is_email_verified", True)

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True.")
        user = self.create_user(email, password, **extra_fields)
        # Assign ADMINISTRATOR RBAC role if roles are already seeded
        try:
            from apps.roles.constants import ROLE_ADMINISTRATOR
            from apps.roles.models import Role, UserRole

            admin_role = Role.objects.filter(code=ROLE_ADMINISTRATOR).first()
            if admin_role:
                UserRole.objects.get_or_create(user=user, role=admin_role)
        except Exception:
            pass
        return user


class User(AbstractBaseUser, PermissionsMixin, TimeStampedUUIDModel):
    """Custom PTLens User entity with UUID PK and email authentication."""

    email = models.EmailField(unique=True, max_length=254, db_index=True)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    is_email_verified = models.BooleanField(default=False)
    email_verified_at = models.DateTimeField(null=True, blank=True)
    is_suspended = models.BooleanField(default=False, db_index=True)
    suspended_at = models.DateTimeField(null=True, blank=True)
    suspension_reason = models.TextField(blank=True, default="")

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: list[str] = []

    class Meta:
        db_table = "users"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["email", "is_active"]),
            models.Index(fields=["is_suspended", "is_active"]),
        ]

    def __str__(self) -> str:
        return self.email

    @property
    def role_codes(self) -> list[str]:
        return list(self.user_roles.values_list("role__code", flat=True))

    @property
    def permission_codes(self) -> list[str]:
        return sorted(
            set(
                self.user_roles.values_list(
                    "role__permissions__code", flat=True
                ).exclude(role__permissions__code__isnull=True)
            )
        )


class UserProfile(TimeStampedUUIDModel):
    """Personal profile information stored separately from auth credentials."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="profile",
    )
    first_name = models.CharField(max_length=100, blank=True, default="")
    last_name = models.CharField(max_length=100, blank=True, default="")
    display_name = models.CharField(max_length=150, blank=True, default="")
    phone_number = models.CharField(max_length=30, blank=True, default="")
    timezone = models.CharField(max_length=64, default="UTC")
    locale = models.CharField(max_length=16, default="en-US")

    class Meta:
        db_table = "user_profiles"

    def __str__(self) -> str:
        return self.display_name or f"Profile({self.user_id})"


class UserConsent(models.Model):
    """Immutable record of legal terms and privacy consent versions."""

    class ConsentType(models.TextChoices):
        TERMS_OF_SERVICE = "TERMS_OF_SERVICE", "Terms of Service"
        PRIVACY_POLICY = "PRIVACY_POLICY", "Privacy Policy"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="consents",
    )
    consent_type = models.CharField(max_length=40, choices=ConsentType.choices)
    version = models.CharField(max_length=50)
    accepted_at = models.DateTimeField(auto_now_add=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=512, blank=True, default="")

    class Meta:
        db_table = "user_consents"
        ordering = ["-accepted_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "consent_type", "version"],
                name="unique_user_consent_version",
            )
        ]

    def __str__(self) -> str:
        return f"{self.user_id} accepted {self.consent_type} v{self.version}"


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


class OneTimeTokenBase(models.Model):
    """Abstract base for hashed single-use email verification & reset tokens."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
    )
    token_hash = models.CharField(max_length=64, unique=True, db_index=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        abstract = True

    @classmethod
    def issue(cls, user, ttl_hours: int = 24) -> tuple["OneTimeTokenBase", str]:
        raw_token = secrets.token_urlsafe(32)
        instance = cls.objects.create(
            user=user,
            token_hash=_hash_token(raw_token),
            expires_at=timezone.now() + timedelta(hours=ttl_hours),
        )
        return instance, raw_token

    @classmethod
    def find_valid(cls, raw_token: str):
        token_hash = _hash_token(raw_token)
        return (
            cls.objects.select_related("user")
            .filter(
                token_hash=token_hash,
                used_at__isnull=True,
                expires_at__gt=timezone.now(),
            )
            .first()
        )

    def mark_used(self) -> None:
        self.used_at = timezone.now()
        self.save(update_fields=["used_at"])


class EmailVerificationToken(OneTimeTokenBase):
    class Meta:
        db_table = "email_verification_tokens"


class PasswordResetToken(OneTimeTokenBase):
    class Meta:
        db_table = "password_reset_tokens"
