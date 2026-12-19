from datetime import timedelta
import pytest
from django.urls import reverse
from rest_framework_simplejwt.tokens import AccessToken

from apps.accounts.models import EmailVerificationToken, PasswordResetToken, User, UserConsent
from apps.audit.models import AuditLog


@pytest.mark.django_db
class TestAuthentication:
    def test_successful_registration_creates_candidate_and_consents(self, api_client, seeded_roles):
        payload = {
            "email": "candidate1@ptlens.test",
            "password": "StrongPassword!123",
            "password_confirm": "StrongPassword!123",
            "first_name": "Maya",
            "last_name": "Lin",
            "terms_accepted": True,
            "privacy_accepted": True,
        }
        response = api_client.post(reverse("auth-register"), payload, format="json")
        assert response.status_code == 201
        assert "access" in response.data
        assert "password" not in response.data["user"]
        assert response.data["user"]["roles"] == ["CANDIDATE"]
        assert User.objects.filter(email="candidate1@ptlens.test").exists()
        user = User.objects.get(email="candidate1@ptlens.test")
        assert user.id is not None
        assert UserConsent.objects.filter(user=user).count() == 2
        assert AuditLog.objects.filter(action="USER_REGISTERED", entity_id=str(user.id)).exists()

    def test_duplicate_email_registration_rejected(self, api_client, make_user):
        make_user("dup@ptlens.test")
        payload = {
            "email": "dup@ptlens.test",
            "password": "StrongPassword!123",
            "password_confirm": "StrongPassword!123",
            "terms_accepted": True,
            "privacy_accepted": True,
        }
        response = api_client.post(reverse("auth-register"), payload, format="json")
        assert response.status_code == 400
        assert "email" in response.data["error"]["details"]

    def test_successful_login_and_current_user(self, api_client, make_user):
        make_user("login@ptlens.test", password="ValidPassword!99")
        response = api_client.post(
            reverse("auth-login"),
            {"email": "login@ptlens.test", "password": "ValidPassword!99"},
            format="json",
        )
        assert response.status_code == 200
        access = response.data["access"]
        assert "ptlens_refresh" in response.cookies

        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        me = api_client.get(reverse("auth-me"))
        assert me.status_code == 200
        assert me.data["email"] == "login@ptlens.test"
        assert "password" not in me.data

    def test_invalid_password_rejected(self, api_client, make_user):
        make_user("badpass@ptlens.test", password="ValidPassword!99")
        response = api_client.post(
            reverse("auth-login"),
            {"email": "badpass@ptlens.test", "password": "WrongPassword!00"},
            format="json",
        )
        assert response.status_code == 400

    def test_expired_token_rejected(self, api_client, make_user):
        user = make_user("expired@ptlens.test")
        token = AccessToken.for_user(user)
        token.set_exp(lifetime=timedelta(seconds=-10))
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {str(token)}")
        response = api_client.get(reverse("auth-me"))
        assert response.status_code == 401

    def test_protected_endpoint_requires_auth(self, api_client):
        response = api_client.get(reverse("auth-me"))
        assert response.status_code == 401

    def test_logout_blacklists_refresh_token(self, api_client, make_user):
        make_user("logout@ptlens.test", password="ValidPassword!99")
        login = api_client.post(
            reverse("auth-login"),
            {"email": "logout@ptlens.test", "password": "ValidPassword!99"},
            format="json",
        )
        refresh_cookie = login.cookies["ptlens_refresh"].value
        assert refresh_cookie

        logout_resp = api_client.post(reverse("auth-logout"), format="json")
        assert logout_resp.status_code == 200

        # Trying to reuse blacklisted refresh token must fail
        reuse_resp = api_client.post(
            reverse("auth-token-refresh"),
            {"refresh": refresh_cookie},
            format="json",
        )
        assert reuse_resp.status_code == 401

    def test_email_verification_and_password_reset_tokens(self, api_client, make_user):
        user = make_user("flow@ptlens.test")
        user.is_email_verified = False
        user.save(update_fields=["is_email_verified"])

        _, verify_token = EmailVerificationToken.issue(user)
        verify_resp = api_client.post(
            reverse("auth-email-verify"), {"token": verify_token}, format="json"
        )
        assert verify_resp.status_code == 200
        user.refresh_from_db()
        assert user.is_email_verified is True

        _, reset_token = PasswordResetToken.issue(user)
        reset_resp = api_client.post(
            reverse("auth-password-reset"),
            {
                "token": reset_token,
                "new_password": "NewStrongPassword!2026",
                "new_password_confirm": "NewStrongPassword!2026",
            },
            format="json",
        )
        assert reset_resp.status_code == 200
        user.refresh_from_db()
        assert user.check_password("NewStrongPassword!2026")
