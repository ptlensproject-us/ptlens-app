import csv
import hashlib
import hmac
import io
import uuid
from datetime import timedelta
from decimal import Decimal, ROUND_HALF_UP
from typing import Any

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.assessment_events.models import AssessmentEvent
from apps.assessments.models import Assessment
from apps.attempts.models import AssessmentAttempt, AttemptResponse
from apps.audit.services import record_audit_event
from apps.taxonomy.models import QuestionTagMapping
from .models import (
    Coupon,
    DiscountType,
    Entitlement,
    EntitlementSource,
    EntitlementStatus,
    PaymentOrder,
    PaymentStatus,
    PaymentWebhookEvent,
    Product,
)

User = get_user_model()
QUANT_2 = Decimal("0.01")


def validate_and_calculate_coupon(
    coupon_code: str, product: Product, candidate
) -> tuple[Coupon | None, Decimal, str | None]:
    """Server-side coupon validation preventing expired/overused/negative discounts."""
    if not coupon_code or not coupon_code.strip():
        return None, Decimal("0.00"), None

    code = coupon_code.strip().upper()
    coupon = Coupon.objects.filter(code=code, is_active=True).first()
    if not coupon:
        return None, Decimal("0.00"), "Coupon code is invalid or inactive."

    now = timezone.now()
    if coupon.valid_from and now < coupon.valid_from:
        return None, Decimal("0.00"), "Coupon is not yet active."
    if coupon.valid_until and now > coupon.valid_until:
        return None, Decimal("0.00"), "Coupon has expired."
    if coupon.max_uses is not None and coupon.used_count >= coupon.max_uses:
        return None, Decimal("0.00"), "Coupon usage limit has been reached."
    if product.price < coupon.min_purchase_amount:
        return None, Decimal("0.00"), "Order does not meet the minimum purchase amount."

    if coupon.applicable_products.exists() and not coupon.applicable_products.filter(id=product.id).exists():
        return None, Decimal("0.00"), "Coupon is not applicable to this product."

    user_uses = PaymentOrder.objects.filter(
        candidate=candidate,
        coupon=coupon,
        status=PaymentStatus.SUCCESS,
    ).count()
    if user_uses >= coupon.per_user_limit:
        return None, Decimal("0.00"), "You have already used this coupon the maximum number of times."

    if coupon.discount_type == DiscountType.PERCENTAGE:
        discount = (product.price * (coupon.discount_value / Decimal("100.00"))).quantize(
            QUANT_2, rounding=ROUND_HALF_UP
        )
    else:
        discount = coupon.discount_value.quantize(QUANT_2, rounding=ROUND_HALF_UP)

    # Never allow negative checkout totals
    if discount > product.price:
        discount = product.price
    return coupon, discount, None


def verify_stripe_webhook_signature(raw_body: bytes, sig_header: str, secret: str) -> bool:
    """Verify HMAC-SHA256 webhook signature compatible with Stripe-Signature header."""
    if not secret or not sig_header:
        return False
    parts = {}
    for kv in sig_header.split(","):
        if "=" in kv:
            k, v = kv.strip().split("=", 1)
            parts.setdefault(k, []).append(v)
    timestamps = parts.get("t")
    signatures = parts.get("v1")
    if not timestamps or not signatures:
        return False

    signed_payload = f"{timestamps[0]}.".encode("utf-8") + raw_body
    expected = hmac.new(
        secret.encode("utf-8"), signed_payload, hashlib.sha256
    ).hexdigest()
    return any(hmac.compare_digest(expected, sig) for sig in signatures)


@transaction.atomic
def create_checkout_order(
    candidate,
    product: Product,
    coupon_code: str = "",
    idempotency_key: str = "",
) -> tuple[PaymentOrder | None, str | None]:
    now = timezone.now()
    if not product.is_active:
        return None, "Product is not currently available."
    if product.available_from and now < product.available_from:
        return None, "Product is not yet available."
    if product.available_until and now > product.available_until:
        return None, "Product availability has ended."

    if idempotency_key:
        existing = PaymentOrder.objects.filter(
            idempotency_key=idempotency_key, candidate=candidate
        ).first()
        if existing:
            return existing, None

    coupon, discount, coupon_err = validate_and_calculate_coupon(coupon_code, product, candidate)
    if coupon_err:
        return None, coupon_err

    subtotal = product.price.quantize(QUANT_2, rounding=ROUND_HALF_UP)
    total = max(Decimal("0.00"), subtotal - discount).quantize(QUANT_2, rounding=ROUND_HALF_UP)
    key = idempotency_key or f"ord-{uuid.uuid4().hex}"

    order = PaymentOrder.objects.create(
        candidate=candidate,
        product=product,
        coupon=coupon,
        provider="stripe",
        provider_order_id=f"cs_test_{uuid.uuid4().hex[:16]}",
        amount_subtotal=subtotal,
        discount_amount=discount,
        amount_total=total,
        currency=product.currency,
        status=PaymentStatus.PENDING,
        idempotency_key=key,
    )
    return order, None


@transaction.atomic
def process_payment_success(
    order: PaymentOrder, provider_payment_id: str = ""
) -> tuple[PaymentOrder, list[Entitlement]]:
    """Idempotent payment finalization and automatic entitlement creation."""
    locked = PaymentOrder.objects.select_for_update().get(id=order.id)
    if locked.status == PaymentStatus.SUCCESS:
        existing_ents = list(Entitlement.objects.filter(payment_order=locked))
        return locked, existing_ents

    now = timezone.now()
    locked.status = PaymentStatus.SUCCESS
    locked.paid_at = now
    if provider_payment_id:
        locked.provider_payment_id = provider_payment_id[:160]
    locked.save(update_fields=["status", "paid_at", "provider_payment_id", "updated_at"])

    if locked.coupon_id:
        coupon = Coupon.objects.select_for_update().get(id=locked.coupon_id)
        coupon.used_count += 1
        coupon.save(update_fields=["used_count", "updated_at"])

    expires_at = (
        now + timedelta(days=locked.product.access_duration_days)
        if locked.product.access_duration_days
        else None
    )

    created_entitlements: list[Entitlement] = []
    for mapping in locked.product.assessment_mappings.select_related("assessment"):
        ent, _ = Entitlement.objects.get_or_create(
            payment_order=locked,
            assessment=mapping.assessment,
            defaults={
                "candidate": locked.candidate,
                "product": locked.product,
                "source": EntitlementSource.PAYMENT,
                "status": EntitlementStatus.ACTIVE,
                "permitted_attempts": locked.product.permitted_attempts,
                "starts_at": now,
                "expires_at": expires_at,
                "reason": f"Automatic grant from payment {locked.id}",
            },
        )
        created_entitlements.append(ent)

    return locked, created_entitlements


@transaction.atomic
def handle_stripe_webhook(
    *,
    event_id: str,
    event_type: str,
    payload: dict[str, Any],
    signature_verified: bool,
) -> tuple[PaymentWebhookEvent, bool, str]:
    """Idempotent webhook handler. Returns (event_obj, is_duplicate, message)."""
    # Reject unverified signatures BEFORE persisting event_id so attackers
    # cannot poison idempotency for legitimate future webhook deliveries.
    if not signature_verified:
        evt = PaymentWebhookEvent(
            provider="stripe",
            event_id=f"unverified-{uuid.uuid4().hex}",
            event_type=event_type[:120],
            payload={},
            signature_verified=False,
            processed=False,
            error_message="Webhook signature verification failed.",
        )
        return evt, False, evt.error_message

    existing = PaymentWebhookEvent.objects.filter(event_id=event_id).first()
    if existing:
        return existing, True, "Duplicate webhook event ignored."

    try:
        evt = PaymentWebhookEvent.objects.create(
            provider="stripe",
            event_id=event_id[:160],
            event_type=event_type[:120],
            payload=payload,
            signature_verified=True,
            processed=False,
        )
    except IntegrityError:
        existing = PaymentWebhookEvent.objects.get(event_id=event_id)
        return existing, True, "Duplicate webhook event ignored."

    data_obj = (payload.get("data") or {}).get("object") or {}
    provider_order_id = data_obj.get("order_id") or data_obj.get("id") or ""
    provider_payment_id = data_obj.get("payment_intent") or ""
    order = PaymentOrder.objects.filter(provider_order_id=provider_order_id).first()

    if order:
        if event_type in ("checkout.session.completed", "payment_intent.succeeded"):
            # Verify server-side amount/currency if supplied
            paid_amt = data_obj.get("amount_total")
            if paid_amt is not None:
                expected_cents = int((order.amount_total * Decimal("100")).to_integral_value())
                if int(paid_amt) != expected_cents:
                    evt.error_message = "Payment amount mismatch."
                    evt.save(update_fields=["error_message"])
                    return evt, False, evt.error_message
            process_payment_success(order, provider_payment_id=provider_payment_id)
        elif event_type == "payment_intent.payment_failed":
            if order.status != PaymentStatus.SUCCESS:
                order.status = PaymentStatus.FAILED
                order.failure_reason = str(data_obj.get("failure_message") or "Payment failed")
                order.save(update_fields=["status", "failure_reason", "updated_at"])
        elif event_type == "charge.refunded":
            order.status = PaymentStatus.REFUNDED
            order.refunded_at = timezone.now()
            order.save(update_fields=["status", "refunded_at", "updated_at"])
            # Revoke active entitlements tied to refunded order (historical attempts preserved!)
            Entitlement.objects.filter(
                payment_order=order, status=EntitlementStatus.ACTIVE
            ).update(status=EntitlementStatus.REVOKED)

    evt.processed = True
    evt.processed_at = timezone.now()
    evt.save(update_fields=["processed", "processed_at"])
    return evt, False, "Processed successfully."


def _redact_id(value: Any) -> str:
    return hashlib.sha256(str(value).encode("utf-8")).hexdigest()[:12]


def build_export_csv(export_type: str, de_identified: bool = False) -> tuple[str, int]:
    """Generate CSV export string and row count with optional de-identification."""
    buf = io.StringIO()
    writer = csv.writer(buf)
    count = 0

    if export_type == "candidates":
        writer.writerow(["user_id", "identifier", "is_active", "is_email_verified", "is_suspended", "created_at"])
        for u in User.objects.all().order_by("-created_at")[:5000]:
            ident = f"anon-{_redact_id(u.id)}" if de_identified else u.email
            writer.writerow([str(u.id), ident, u.is_active, u.is_email_verified, u.is_suspended, u.created_at.isoformat()])
            count += 1
    elif export_type == "attempts":
        writer.writerow(["attempt_id", "candidate", "assessment_code", "version", "attempt_number", "status", "started_at", "submitted_at"])
        for a in AssessmentAttempt.objects.select_related("candidate", "assessment", "assessment_version")[:5000]:
            cand = f"anon-{_redact_id(a.candidate_id)}" if de_identified else a.candidate.email
            writer.writerow([str(a.id), cand, a.assessment.code, a.assessment_version.version_number, a.attempt_number, a.status, a.started_at.isoformat(), a.submitted_at.isoformat() if a.submitted_at else ""])
            count += 1
    elif export_type == "responses":
        writer.writerow(["response_id", "attempt_id", "question_version_id", "selected_options", "is_flagged", "revision"])
        for r in AttemptResponse.objects.all()[:5000]:
            writer.writerow([str(r.id), str(r.attempt_id), str(r.question_version_id), ",".join(r.selected_option_keys), r.is_flagged, r.revision])
            count += 1
    elif export_type == "taxonomy":
        writer.writerow(["question_version_id", "dimension_code", "tag_code", "tag_label"])
        for tm in QuestionTagMapping.objects.select_related("tag_value__dimension")[:5000]:
            writer.writerow([str(tm.question_version_id), tm.tag_value.dimension.code, tm.tag_value.code, tm.tag_value.label])
            count += 1
    elif export_type == "events":
        writer.writerow(["event_id", "attempt_id", "user_ref", "event_type", "sequence_number", "client_timestamp", "server_received_at"])
        for e in AssessmentEvent.objects.all()[:5000]:
            u_ref = f"anon-{_redact_id(e.user_id)}" if de_identified else str(e.user_id)
            writer.writerow([str(e.id), str(e.attempt_id or ""), u_ref, e.event_type, e.sequence_number, e.client_timestamp.isoformat(), e.server_received_at.isoformat()])
            count += 1
    elif export_type == "payments":
        writer.writerow(["order_id", "candidate", "product_code", "amount_total", "currency", "status", "created_at"])
        for p in PaymentOrder.objects.select_related("candidate", "product")[:5000]:
            cand = f"anon-{_redact_id(p.candidate_id)}" if de_identified else p.candidate.email
            writer.writerow([str(p.id), cand, p.product.code, str(p.amount_total), p.currency, p.status, p.created_at.isoformat()])
            count += 1
    elif export_type == "entitlements":
        writer.writerow(["entitlement_id", "candidate", "assessment_code", "source", "status", "permitted_attempts", "expires_at"])
        for e in Entitlement.objects.select_related("candidate", "assessment")[:5000]:
            cand = f"anon-{_redact_id(e.candidate_id)}" if de_identified else e.candidate.email
            writer.writerow([str(e.id), cand, e.assessment.code, e.source, e.status, e.permitted_attempts, e.expires_at.isoformat() if e.expires_at else ""])
            count += 1
    else:
        raise ValueError(f"Unsupported export_type '{export_type}'.")

    return buf.getvalue(), count
