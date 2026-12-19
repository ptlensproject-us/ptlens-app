import uuid
from django.conf import settings
from django.db import models

from apps.common.models import TimeStampedUUIDModel


class Permission(TimeStampedUUIDModel):
    """Granular capability assigned to roles."""

    code = models.CharField(max_length=100, unique=True, db_index=True)
    name = models.CharField(max_length=150)
    category = models.CharField(max_length=60, db_index=True)
    description = models.TextField(blank=True)

    class Meta:
        db_table = "permissions"
        ordering = ["category", "code"]

    def __str__(self) -> str:
        return self.code


class Role(TimeStampedUUIDModel):
    """Platform role definition supporting RBAC."""

    code = models.CharField(max_length=60, unique=True, db_index=True)
    name = models.CharField(max_length=120)
    description = models.TextField(blank=True)
    is_system = models.BooleanField(default=True)
    permissions = models.ManyToManyField(
        Permission,
        through="RolePermission",
        related_name="roles",
        blank=True,
    )

    class Meta:
        db_table = "roles"
        ordering = ["name"]

    def __str__(self) -> str:
        return f"{self.name} ({self.code})"


class RolePermission(models.Model):
    """Explicit join table between Role and Permission."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    role = models.ForeignKey(Role, on_delete=models.CASCADE, related_name="role_permissions")
    permission = models.ForeignKey(
        Permission, on_delete=models.CASCADE, related_name="role_permissions"
    )
    granted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "role_permissions"
        constraints = [
            models.UniqueConstraint(
                fields=["role", "permission"], name="unique_role_permission"
            )
        ]

    def __str__(self) -> str:
        return f"{self.role.code} -> {self.permission.code}"


class UserRole(models.Model):
    """Assignment of a role to a user, tracked separately from the User table."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="user_roles",
    )
    role = models.ForeignKey(Role, on_delete=models.PROTECT, related_name="user_roles")
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="roles_assigned_by_me",
    )
    assigned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "user_roles"
        ordering = ["-assigned_at"]
        constraints = [
            models.UniqueConstraint(fields=["user", "role"], name="unique_user_role")
        ]
        indexes = [
            models.Index(fields=["user", "role"]),
        ]

    def __str__(self) -> str:
        return f"{self.user_id} -> {self.role.code}"
