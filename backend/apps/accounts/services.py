import logging
from django.conf import settings
from django.core.mail import send_mail

from .models import EmailVerificationToken, PasswordResetToken

logger = logging.getLogger(__name__)


def set_refresh_cookie(response, refresh_token: str) -> None:
    max_age = int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds())
    response.set_cookie(
        key=settings.AUTH_COOKIE_NAME,
        value=refresh_token,
        max_age=max_age,
        httponly=True,
        secure=settings.AUTH_COOKIE_SECURE,
        samesite=settings.AUTH_COOKIE_SAMESITE,
        domain=settings.AUTH_COOKIE_DOMAIN,
        path=settings.AUTH_COOKIE_PATH,
    )


def clear_refresh_cookie(response) -> None:
    response.delete_cookie(
        key=settings.AUTH_COOKIE_NAME,
        domain=settings.AUTH_COOKIE_DOMAIN,
        path=settings.AUTH_COOKIE_PATH,
        samesite=settings.AUTH_COOKIE_SAMESITE,
    )


def send_verification_email(user) -> str:
    """Issue a hashed email verification token and dispatch via configured backend."""
    _, raw_token = EmailVerificationToken.issue(user, ttl_hours=24)
    verify_url = f"{settings.FRONTEND_URL.rstrip('/')}/verify-email?token={raw_token}"
    subject = "Verify your PTLens account"
    body = (
        "Hello,\n\n"
        "Please verify your email address for your PTLens account by opening the link below:\n"
        f"{verify_url}\n\n"
        "This link expires in 24 hours. If you did not create this account, you can ignore this message."
    )
    try:
        send_mail(
            subject=subject,
            message=body,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=False,
        )
    except Exception:
        logger.exception("Failed to send verification email to user_id=%s", user.id)
    return raw_token


def send_password_reset_email(user) -> str:
    """Issue a hashed password reset token and dispatch via configured backend."""
    _, raw_token = PasswordResetToken.issue(user, ttl_hours=2)
    reset_url = f"{settings.FRONTEND_URL.rstrip('/')}/reset-password?token={raw_token}"
    subject = "Reset your PTLens password"
    body = (
        "Hello,\n\n"
        "A password reset was requested for your PTLens account. Use the link below to set a new password:\n"
        f"{reset_url}\n\n"
        "This link expires in 2 hours. If you did not request a reset, no changes have been made."
    )
    try:
        send_mail(
            subject=subject,
            message=body,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=False,
        )
    except Exception:
        logger.exception("Failed to send password reset email to user_id=%s", user.id)
    return raw_token
