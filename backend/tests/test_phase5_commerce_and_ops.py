import hashlib
import hmac
import json
import time
from decimal import Decimal

import pytest
from django.test import override_settings
from django.utils import timezone

from apps.assessments.models import Assessment, AssessmentItem, AssessmentStatus, AssessmentVersion
from apps.audit.models import AuditLog
from apps.commerce.models import (
    Coupon,
    DiscountType,
    Entitlement,
    EntitlementStatus,
    PaymentOrder,
    PaymentStatus,
    Product,
    ProductAssessmentMapping,
)
from apps.questions.models import Question, QuestionOption, QuestionStatus, QuestionVersion
from apps.roles.constants import ROLE_ADMINISTRATOR, ROLE_CANDIDATE, ROLE_SUPPORT


def _sign(body_bytes: bytes, secret: str) -> str:
    ts = str(int(time.time()))
    signed = f"{ts}.".encode("utf-8") + body_bytes
    sig = hmac.new(secret.encode("utf-8"), signed, hashlib.sha256).hexdigest()
    return f"t={ts},v1={sig}"


def _make_published_assessment(admin, code="ASM-COM1"):
    q = Question.objects.create(question_code=f"Q-{code}", status=QuestionStatus.APPROVED, created_by=admin)
    qv = QuestionVersion.objects.create(
        question=q, version_number=1, stem="Commercial test stem?", status=QuestionStatus.APPROVED, is_locked=True, created_by=admin
    )
    QuestionOption.objects.create(question_version=qv, option_key="A", option_text="Opt A", is_correct=True)
    QuestionOption.objects.create(question_version=qv, option_key="B", option_text="Opt B", is_correct=False)
    q.current_version = qv
    q.published_version = qv
    q.save(update_fields=["current_version", "published_version"])

    asm = Assessment.objects.create(code=code, title="Commercial Mock", status=AssessmentStatus.PUBLISHED, created_by=admin)
    ver = AssessmentVersion.objects.create(
        assessment=asm, version_number=1, title=asm.title, question_count=1, status=AssessmentStatus.PUBLISHED, is_locked=True, published_at=timezone.now()
    )
    AssessmentItem.objects.create(assessment_version=ver, question=q, question_version=qv, display_order=1)
    asm.current_version = ver
    asm.published_version = ver
    asm.save(update_fields=["current_version", "published_version"])
    return asm


@pytest.mark.django_db
class TestPhase5CommerceAndOps:
    @override_settings(STRIPE_WEBHOOK_SECRET="whsec_test_secret_123")
    def test_paid_checkout_webhook_entitlement_and_duplicate_prevention(self, make_user, auth_client, client):
        admin = make_user("adm-c1@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        cand = make_user("cand-c1@ptlens.test", role_code=ROLE_CANDIDATE)
        asm = _make_published_assessment(admin)

        prod = Product.objects.create(
            code="BUNDLE-01", name="Mock Bundle", price=Decimal("100.00"), currency="USD", permitted_attempts=2, access_duration_days=30
        )
        ProductAssessmentMapping.objects.create(product=prod, assessment=asm)
        Coupon.objects.create(
            code="SAVE20", discount_type=DiscountType.PERCENTAGE, discount_value=Decimal("20.00"), max_uses=5, per_user_limit=1
        )

        # Before purchase, candidate is blocked by entitlement gate
        cand_client = auth_client(cand)
        blocked = cand_client.post("/api/v1/attempts/start/", {"assessment_id": str(asm.id)})
        assert blocked.status_code == 403
        assert blocked.data["error"]["code"] == "entitlement_required"

        # Checkout applies coupon server-side: 100 - 20 = 80.00
        co = cand_client.post(
            "/api/v1/commerce/checkout/",
            {"product_id": str(prod.id), "coupon_code": "SAVE20", "idempotency_key": "idem-1"},
        )
        assert co.status_code == 201
        assert co.data["amount_total"] == "80.00"
        provider_order_id = co.data["provider_order_id"]

        # Invalid signature rejected
        payload = {
            "id": "evt_test_001",
            "type": "checkout.session.completed",
            "data": {"object": {"id": provider_order_id, "amount_total": 8000, "payment_intent": "pi_123"}},
        }
        raw = json.dumps(payload).encode("utf-8")
        bad = client.post("/api/v1/webhooks/payments/stripe/", data=raw, content_type="application/json", HTTP_STRIPE_SIGNATURE="t=1,v1=invalid")
        assert bad.status_code == 400
        assert Entitlement.objects.filter(candidate=cand).count() == 0

        # Valid webhook succeeds and grants exactly 1 entitlement
        sig = _sign(raw, "whsec_test_secret_123")
        ok = client.post("/api/v1/webhooks/payments/stripe/", data=raw, content_type="application/json", HTTP_STRIPE_SIGNATURE=sig)
        assert ok.status_code == 200
        assert ok.data["duplicate"] is False
        assert PaymentOrder.objects.get(provider_order_id=provider_order_id).status == PaymentStatus.SUCCESS
        assert Entitlement.objects.filter(candidate=cand, assessment=asm, status=EntitlementStatus.ACTIVE).count() == 1

        # Duplicate webhook ignored (no duplicate entitlement!)
        dup = client.post("/api/v1/webhooks/payments/stripe/", data=raw, content_type="application/json", HTTP_STRIPE_SIGNATURE=sig)
        assert dup.status_code == 200
        assert dup.data["duplicate"] is True
        assert Entitlement.objects.filter(candidate=cand, assessment=asm).count() == 1

        # Now candidate can start the assessment!
        started = cand_client.post("/api/v1/attempts/start/", {"assessment_id": str(asm.id)})
        assert started.status_code == 201

    def test_manual_grant_support_notes_and_deidentified_export(self, make_user, auth_client):
        admin = make_user("adm-c2@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        support = make_user("sup-c2@ptlens.test", role_code=ROLE_SUPPORT)
        cand = make_user("cand-c2@ptlens.test", role_code=ROLE_CANDIDATE)
        asm = _make_published_assessment(admin, code="ASM-FREE")

        adm_client = auth_client(admin)
        grant = adm_client.post(
            "/api/v1/admin/entitlements/",
            {"candidate_id": str(cand.id), "assessment_id": str(asm.id), "source": "FREE", "permitted_attempts": 1, "reason": "Scholarship"},
        )
        assert grant.status_code == 201
        assert AuditLog.objects.filter(action="ENTITLEMENT_GRANTED").exists()

        # Support can add note; candidate blocked
        sup_client = auth_client(support)
        assert sup_client.post("/api/v1/admin/support/notes/", {"candidate_id": str(cand.id), "note": "Verified access", "escalated_to_admin": False}).status_code == 201
        assert auth_client(cand).get("/api/v1/admin/support/notes/").status_code == 403

        # De-identified CSV export omits real email
        exp = adm_client.post("/api/v1/admin/exports/", {"export_type": "candidates", "de_identified": True})
        assert exp.status_code == 200
        content = exp.content.decode("utf-8")
        assert "anon-" in content
        assert "cand-c2@ptlens.test" not in content
