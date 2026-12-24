from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from rest_framework.test import APIClient

from apps.accounts.models import UserProfile
from apps.audit.models import AuditLog
from apps.commerce.models import PaymentOrder, PaymentStatus, Product
from apps.roles.constants import (
    ROLE_ADMINISTRATOR,
    ROLE_CANDIDATE,
    ROLE_CONTENT_EDITOR,
    ROLE_REVIEWER,
    ROLE_SUPPORT,
)
from apps.roles.models import Role, UserRole

User = get_user_model()


def _mk_user(email: str, role_code: str):
    u = User.objects.create_user(
        email=email,
        password="StrongPassword!123",
        is_active=True,
        is_email_verified=True,
    )
    UserProfile.objects.create(user=u, first_name=role_code.title(), last_name="Test", display_name=role_code)
    UserRole.objects.create(user=u, role=Role.objects.get(code=role_code))
    return u


def _client(user) -> APIClient:
    c = APIClient()
    c.force_authenticate(user=user)
    return c


@pytest.mark.django_db
class TestSupportDashboardAndRBAC:
    def setup_method(self):
        call_command("seed_roles")
        self.admin = _mk_user("admin.sup@ptlens.test", ROLE_ADMINISTRATOR)
        self.editor = _mk_user("editor.sup@ptlens.test", ROLE_CONTENT_EDITOR)
        self.reviewer = _mk_user("reviewer.sup@ptlens.test", ROLE_REVIEWER)
        self.support = _mk_user("support.sup@ptlens.test", ROLE_SUPPORT)
        self.candidate = _mk_user("cand.sup@ptlens.test", ROLE_CANDIDATE)

    def test_support_dashboard_candidates_payment_diagnosis_and_requests(self):
        product = Product.objects.create(
            code="PROD-SUP-1",
            name="Mock Licensure Diagnostic",
            price=Decimal("49.00"),
            currency="USD",
        )
        PaymentOrder.objects.create(
            candidate=self.candidate,
            product=product,
            amount_subtotal=Decimal("49.00"),
            amount_total=Decimal("49.00"),
            currency="USD",
            status=PaymentStatus.SUCCESS,
            idempotency_key="idem-sup-test-1",
        )

        sup = _client(self.support)

        dash = sup.get("/api/v1/support/dashboard/")
        assert dash.status_code == 200
        assert dash.data["counts"]["total_candidates"] >= 1

        cands = sup.get(f"/api/v1/support/candidates/?search={self.candidate.email}")
        assert cands.status_code == 200
        assert cands.data["count"] == 1

        detail = sup.get(f"/api/v1/support/candidates/{self.candidate.id}/")
        assert detail.status_code == 200
        assert len(detail.data["payments"]) == 1
        assert detail.data["payments"][0]["diagnosis"]["code"] == "MISSING_ENTITLEMENT"
        assert AuditLog.objects.filter(action="SUPPORT_CANDIDATE_INSPECTED", entity_id=str(self.candidate.id)).exists()

        payments = sup.get("/api/v1/support/payments/")
        assert payments.status_code == 200
        assert payments.data["count"] == 1
        assert payments.data["results"][0]["diagnosis"]["healthy"] is False

        req_create = sup.post(
            "/api/v1/support/requests/",
            {
                "candidate_id": str(self.candidate.id),
                "category": "MISSING_ASSESSMENT",
                "note": "Paid order succeeded but entitlement missing. Escalating to admin.",
                "escalated_to_admin": True,
            },
            format="json",
        )
        assert req_create.status_code == 201
        assert AuditLog.objects.filter(action="SUPPORT_ESCALATED", entity_id=req_create.data["id"]).exists()

        reqs = sup.get("/api/v1/support/requests/?escalated=true")
        assert reqs.status_code == 200
        assert reqs.data["count"] == 1

    def test_support_rbac_boundaries(self):
        # Non-support/non-admin blocked from support endpoints
        for denied in (self.editor, self.reviewer, self.candidate):
            c = _client(denied)
            assert c.get("/api/v1/support/dashboard/").status_code == 403
            assert c.get("/api/v1/support/candidates/").status_code == 403
            assert c.get("/api/v1/support/payments/").status_code == 403
            assert c.get("/api/v1/support/attempts/").status_code == 403

        assert APIClient().get("/api/v1/support/dashboard/").status_code == 401

        # Support blocked from admin, editor, and reviewer APIs
        sup = _client(self.support)
        assert sup.get("/api/v1/admin/staff/").status_code == 403
        assert sup.get("/api/v1/admin/roles/").status_code == 403
        assert sup.get("/api/v1/admin/config/").status_code == 403
        assert sup.get("/api/v1/questions/editor-dashboard/").status_code == 403
        assert sup.get("/api/v1/reviewer/dashboard/").status_code == 403
