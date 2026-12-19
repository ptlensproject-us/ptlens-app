from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from .models import EmailVerificationToken, PasswordResetToken, User, UserConsent, UserProfile


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    ordering = ("-created_at",)
    list_display = ("email", "is_active", "is_email_verified", "is_suspended", "is_staff", "created_at")
    list_filter = ("is_active", "is_email_verified", "is_suspended", "is_staff")
    search_fields = ("email",)
    readonly_fields = ("id", "created_at", "updated_at", "last_login", "email_verified_at", "suspended_at")
    fieldsets = (
        (None, {"fields": ("id", "email", "password")}),
        ("Status", {"fields": ("is_active", "is_email_verified", "email_verified_at", "is_suspended", "suspended_at", "suspension_reason")}),
        ("Permissions", {"fields": ("is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Timestamps", {"fields": ("last_login", "created_at", "updated_at")}),
    )
    add_fieldsets = (
        (None, {"classes": ("wide",), "fields": ("email", "password1", "password2")}),
    )


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "display_name", "timezone", "locale")
    search_fields = ("user__email", "display_name", "first_name", "last_name")


@admin.register(UserConsent)
class UserConsentAdmin(admin.ModelAdmin):
    list_display = ("user", "consent_type", "version", "accepted_at", "ip_address")
    list_filter = ("consent_type", "version")
    search_fields = ("user__email",)
    readonly_fields = ("id", "user", "consent_type", "version", "accepted_at", "ip_address", "user_agent")


@admin.register(EmailVerificationToken)
class EmailVerificationTokenAdmin(admin.ModelAdmin):
    list_display = ("user", "expires_at", "used_at", "created_at")
    search_fields = ("user__email",)


@admin.register(PasswordResetToken)
class PasswordResetTokenAdmin(admin.ModelAdmin):
    list_display = ("user", "expires_at", "used_at", "created_at")
    search_fields = ("user__email",)
