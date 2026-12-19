import pytest
from django.core.management import call_command
from rest_framework.test import APIClient

from apps.accounts.models import User, UserProfile
from apps.candidates.models import CandidateProfile
from apps.roles.constants import (
    ROLE_ADMINISTRATOR,
    ROLE_CANDIDATE,
    ROLE_CONTENT_EDITOR,
    ROLE_REVIEWER,
    ROLE_SUPPORT,
)
from apps.roles.models import Role, UserRole


@pytest.fixture
def api_client() -> APIClient:
    return APIClient()


@pytest.fixture
def seeded_roles(db):
    call_command("seed_roles")
    return {role.code: role for role in Role.objects.all()}


@pytest.fixture
def make_user(db, seeded_roles):
    def _create(email: str, password: str = "StrongPass!2026", role_code: str = ROLE_CANDIDATE):
        user = User.objects.create_user(email=email, password=password, is_email_verified=True)
        UserProfile.objects.create(user=user, display_name=email.split("@")[0])
        if role_code == ROLE_CANDIDATE:
            CandidateProfile.objects.create(user=user)
        UserRole.objects.create(user=user, role=seeded_roles[role_code])
        return user

    return _create


@pytest.fixture
def auth_client(api_client):
    def _authenticate(user: User) -> APIClient:
        client = APIClient()
        client.force_authenticate(user=user)
        return client

    return _authenticate
