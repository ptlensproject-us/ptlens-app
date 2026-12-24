import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from rest_framework.test import APIClient

from apps.accounts.models import UserProfile
from apps.assessments.models import Assessment
from apps.roles.constants import ROLE_CANDIDATE
from apps.roles.models import Role, UserRole

User = get_user_model()


def _client(user) -> APIClient:
    c = APIClient()
    c.force_authenticate(user=user)
    return c


@pytest.mark.django_db
class TestCandidateDashboardAndIsolation:
    def setup_method(self):
        call_command("seed_demo_data", allow_non_debug=True)
        self.entitled = User.objects.get(email="demo.candidate01@example.com")
        self.unentitled = User.objects.create_user(
            email="unentitled.cand@ptlens.test",
            password="StrongPassword!123",
            is_active=True,
            is_email_verified=True,
        )
        UserProfile.objects.create(user=self.unentitled, first_name="No", last_name="Access", display_name="No Access")
        UserRole.objects.create(user=self.unentitled, role=Role.objects.get(code=ROLE_CANDIDATE))

    def test_available_assessments_count_reflects_real_entitlements(self):
        # Entitled demo candidate sees 3 genuinely available assessments
        r_ent = _client(self.entitled).get("/api/v1/candidate/dashboard/")
        assert r_ent.status_code == 200
        assert r_ent.data["summary"]["available_assessments"] == 3

        # Unentitled candidate MUST see 0 available (not 3!)
        r_unent = _client(self.unentitled).get("/api/v1/candidate/dashboard/")
        assert r_unent.status_code == 200
        assert r_unent.data["summary"]["available_assessments"] == 0

    def test_entitlements_and_reports_are_strictly_user_scoped(self):
        ent_list = _client(self.entitled).get("/api/v1/candidate/entitlements/")
        assert ent_list.status_code == 200
        assert ent_list.data["count"] == 3

        unent_list = _client(self.unentitled).get("/api/v1/candidate/entitlements/")
        assert unent_list.status_code == 200
        assert unent_list.data["count"] == 0

        rep_list = _client(self.entitled).get("/api/v1/candidate/reports/")
        assert rep_list.status_code == 200
        assert rep_list.data["count"] == 0

    def test_unentitled_candidate_cannot_start_assessment(self):
        asm = Assessment.objects.get(code="PTL-ASM-FOUNDATIONS")
        resp = _client(self.unentitled).post(
            "/api/v1/attempts/start/",
            {"assessment_id": str(asm.id), "session_id": "sess-unent-1"},
            format="json",
        )
        assert resp.status_code in (400, 403)

    def test_candidate_blocked_from_all_staff_apis(self):
        c = _client(self.entitled)
        assert c.get("/api/v1/admin/staff/").status_code == 403
        assert c.get("/api/v1/admin/roles/").status_code == 403
        assert c.get("/api/v1/questions/editor-dashboard/").status_code == 403
        assert c.get("/api/v1/reviewer/dashboard/").status_code == 403
        assert c.get("/api/v1/support/dashboard/").status_code == 403
