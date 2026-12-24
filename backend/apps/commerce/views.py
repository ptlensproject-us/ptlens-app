from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count, Q, Sum
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.assessments.models import Assessment
from apps.audit.services import record_audit_event
from apps.roles.permissions import IsActiveNotSuspended, IsAdministrator, IsAdminOrSupport
from .models import (
    Coupon,
    DataExportJob,
    DiscountType,
    Entitlement,
    EntitlementSource,
    EntitlementStatus,
    PaymentOrder,
    PaymentStatus,
    Product,
    ProductAssessmentMapping,
    SupportNote,
)
from .services import (
    build_export_csv,
    create_checkout_order,
    handle_stripe_webhook,
    verify_stripe_webhook_signature,
)

User = get_user_model()


class ProductWriteSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=40)
    name = serializers.CharField(max_length=160)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    price = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0.00"))
    currency = serializers.CharField(max_length=8, default="USD")
    access_duration_days = serializers.IntegerField(required=False, allow_null=True, min_value=1)
    permitted_attempts = serializers.IntegerField(default=1, min_value=1)
    is_active = serializers.BooleanField(default=True)
    assessment_ids = serializers.ListField(
        child=serializers.UUIDField(), required=False, default=list
    )


class CouponWriteSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=40)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    discount_type = serializers.ChoiceField(choices=DiscountType.choices)
    discount_value = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0.01"))
    min_purchase_amount = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0.00"), default=Decimal("0.00")
    )
    max_uses = serializers.IntegerField(required=False, allow_null=True, min_value=1)
    per_user_limit = serializers.IntegerField(default=1, min_value=1)
    valid_until = serializers.DateTimeField(required=False, allow_null=True)
    is_active = serializers.BooleanField(default=True)


def _serialize_product(p: Product) -> dict:
    mappings = list(p.assessment_mappings.select_related("assessment"))
    return {
        "id": str(p.id),
        "code": p.code,
        "name": p.name,
        "description": p.description,
        "price": str(p.price),
        "currency": p.currency,
        "access_duration_days": p.access_duration_days,
        "permitted_attempts": p.permitted_attempts,
        "is_active": p.is_active,
        "assessments": [
            {"id": str(m.assessment_id), "code": m.assessment.code, "title": m.assessment.title}
            for m in mappings
        ],
        "created_at": p.created_at.isoformat(),
    }


def _serialize_entitlement(e: Entitlement) -> dict:
    return {
        "id": str(e.id),
        "candidate_id": str(e.candidate_id),
        "candidate_email": e.candidate.email,
        "assessment_id": str(e.assessment_id),
        "assessment_code": e.assessment.code,
        "assessment_title": e.assessment.title,
        "product_code": e.product.code if e.product else None,
        "source": e.source,
        "status": e.status,
        "permitted_attempts": e.permitted_attempts,
        "starts_at": e.starts_at.isoformat(),
        "expires_at": e.expires_at.isoformat() if e.expires_at else None,
        "reason": e.reason,
        "created_at": e.created_at.isoformat(),
    }


# --- Admin Product Management ---
class AdminProductListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(tags=["Commerce Admin"], summary="List all commercial products")
    def get(self, request):
        products = Product.objects.prefetch_related("assessment_mappings__assessment").all()
        return Response({"results": [_serialize_product(p) for p in products]})

    @extend_schema(tags=["Commerce Admin"], summary="Create a commercial product", request=ProductWriteSerializer)
    @transaction.atomic
    def post(self, request):
        ser = ProductWriteSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        p = Product.objects.create(
            code=d["code"].strip().upper(),
            name=d["name"].strip(),
            description=d.get("description", ""),
            price=d["price"],
            currency=d.get("currency", "USD").upper(),
            access_duration_days=d.get("access_duration_days"),
            permitted_attempts=d.get("permitted_attempts", 1),
            is_active=d.get("is_active", True),
        )
        for aid in d.get("assessment_ids", []):
            asm = Assessment.objects.filter(id=aid).first()
            if asm:
                ProductAssessmentMapping.objects.get_or_create(product=p, assessment=asm)
        record_audit_event(
            action="PRODUCT_CREATED",
            entity_type="Product",
            entity_id=str(p.id),
            request=request,
            metadata={"code": p.code, "price": str(p.price)},
        )
        return Response(_serialize_product(p), status=status.HTTP_201_CREATED)


# --- Admin Coupon Management ---
class AdminCouponListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(tags=["Commerce Admin"], summary="List promotional coupons")
    def get(self, request):
        coupons = Coupon.objects.all()
        return Response(
            {
                "results": [
                    {
                        "id": str(c.id),
                        "code": c.code,
                        "discount_type": c.discount_type,
                        "discount_value": str(c.discount_value),
                        "used_count": c.used_count,
                        "max_uses": c.max_uses,
                        "per_user_limit": c.per_user_limit,
                        "is_active": c.is_active,
                        "valid_until": c.valid_until.isoformat() if c.valid_until else None,
                    }
                    for c in coupons
                ]
            }
        )

    @extend_schema(tags=["Commerce Admin"], summary="Create coupon", request=CouponWriteSerializer)
    def post(self, request):
        ser = CouponWriteSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        c = Coupon.objects.create(
            code=d["code"].strip().upper(),
            description=d.get("description", ""),
            discount_type=d["discount_type"],
            discount_value=d["discount_value"],
            min_purchase_amount=d.get("min_purchase_amount", Decimal("0.00")),
            max_uses=d.get("max_uses"),
            per_user_limit=d.get("per_user_limit", 1),
            valid_until=d.get("valid_until"),
            is_active=d.get("is_active", True),
        )
        record_audit_event(
            action="COUPON_CREATED",
            entity_type="Coupon",
            entity_id=str(c.id),
            request=request,
            metadata={"code": c.code},
        )
        return Response({"id": str(c.id), "code": c.code}, status=status.HTTP_201_CREATED)


# --- Admin Payments & Entitlements ---
class AdminPaymentListView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrSupport]

    @extend_schema(tags=["Commerce Admin"], summary="List payment transactions")
    def get(self, request):
        qs = PaymentOrder.objects.select_related("candidate", "product", "coupon").all()
        status_filter = request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter.upper())
        return Response(
            {
                "results": [
                    {
                        "id": str(o.id),
                        "candidate_email": o.candidate.email,
                        "product_code": o.product.code,
                        "product_name": o.product.name,
                        "coupon_code": o.coupon.code if o.coupon else None,
                        "amount_subtotal": str(o.amount_subtotal),
                        "discount_amount": str(o.discount_amount),
                        "amount_total": str(o.amount_total),
                        "currency": o.currency,
                        "status": o.status,
                        "provider": o.provider,
                        "provider_order_id": o.provider_order_id,
                        "paid_at": o.paid_at.isoformat() if o.paid_at else None,
                        "created_at": o.created_at.isoformat(),
                    }
                    for o in qs[:100]
                ]
            }
        )


class AdminEntitlementListGrantView(APIView):
    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated(), IsActiveNotSuspended(), IsAdminOrSupport()]
        return [IsAuthenticated(), IsActiveNotSuspended(), IsAdministrator()]

    @extend_schema(tags=["Commerce Admin"], summary="List entitlements")
    def get(self, request):
        qs = Entitlement.objects.select_related("candidate", "assessment", "product").all()
        cand_id = request.query_params.get("candidate_id")
        if cand_id:
            qs = qs.filter(candidate_id=cand_id)
        return Response({"results": [_serialize_entitlement(e) for e in qs[:100]]})

    @extend_schema(tags=["Commerce Admin"], summary="Grant manual/free entitlement (Admin only)")
    @transaction.atomic
    def post(self, request):
        candidate = get_object_or_404(User, id=request.data.get("candidate_id"))
        assessment = get_object_or_404(Assessment, id=request.data.get("assessment_id"))
        days = request.data.get("access_duration_days")
        permitted = int(request.data.get("permitted_attempts") or 1)
        reason = str(request.data.get("reason") or "Manual administrator grant").strip()
        source = request.data.get("source") or EntitlementSource.MANUAL_GRANT
        now = timezone.now()
        expires_at = now + timedelta(days=int(days)) if days else None

        ent = Entitlement.objects.create(
            candidate=candidate,
            assessment=assessment,
            source=source if source in dict(EntitlementSource.choices) else EntitlementSource.MANUAL_GRANT,
            status=EntitlementStatus.ACTIVE,
            permitted_attempts=max(1, permitted),
            starts_at=now,
            expires_at=expires_at,
            granted_by=request.user,
            reason=reason,
        )
        record_audit_event(
            action="ENTITLEMENT_GRANTED",
            entity_type="Entitlement",
            entity_id=str(ent.id),
            request=request,
            reason=reason,
            metadata={"candidate_email": candidate.email, "assessment_code": assessment.code},
        )
        return Response(_serialize_entitlement(ent), status=status.HTTP_201_CREATED)


class AdminEntitlementRevokeView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(tags=["Commerce Admin"], summary="Revoke an entitlement (Admin only)")
    def post(self, request, entitlement_id):
        ent = get_object_or_404(Entitlement, id=entitlement_id)
        reason = str(request.data.get("reason") or "Revoked by administrator").strip()
        ent.status = EntitlementStatus.REVOKED
        ent.reason = reason
        ent.save(update_fields=["status", "reason", "updated_at"])
        record_audit_event(
            action="ENTITLEMENT_REVOKED",
            entity_type="Entitlement",
            entity_id=str(ent.id),
            request=request,
            reason=reason,
        )
        return Response(_serialize_entitlement(ent))


class AdminCommerceAnalyticsView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(tags=["Commerce Admin"], summary="Get real database-backed commerce analytics")
    def get(self, request):
        agg = PaymentOrder.objects.aggregate(
            total_revenue=Sum("amount_total", filter=Q(status=PaymentStatus.SUCCESS)),
            success_count=Count("id", filter=Q(status=PaymentStatus.SUCCESS)),
            pending_count=Count("id", filter=Q(status=PaymentStatus.PENDING)),
            failed_count=Count("id", filter=Q(status=PaymentStatus.FAILED)),
            refunded_count=Count("id", filter=Q(status=PaymentStatus.REFUNDED)),
        )
        active_ents = Entitlement.objects.filter(status=EntitlementStatus.ACTIVE).count()
        return Response(
            {
                "total_revenue": str(agg["total_revenue"] or Decimal("0.00")),
                "successful_transactions": agg["success_count"] or 0,
                "pending_transactions": agg["pending_count"] or 0,
                "failed_transactions": agg["failed_count"] or 0,
                "refunded_transactions": agg["refunded_count"] or 0,
                "active_entitlements": active_ents,
            }
        )


# --- Candidate Storefront & Checkout ---
class CandidateProductListView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Candidate Commerce"], summary="List active products available for purchase")
    def get(self, request):
        products = Product.objects.filter(is_active=True).prefetch_related("assessment_mappings__assessment")
        return Response({"results": [_serialize_product(p) for p in products]})


class CandidateCheckoutView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Candidate Commerce"], summary="Create a server-validated checkout order")
    def post(self, request):
        product = get_object_or_404(Product, id=request.data.get("product_id"))
        coupon_code = str(request.data.get("coupon_code") or "")
        idem_key = str(request.data.get("idempotency_key") or "")
        order, err = create_checkout_order(
            request.user, product, coupon_code=coupon_code, idempotency_key=idem_key
        )
        if err:
            return Response(
                {"error": {"code": "checkout_failed", "message": err, "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            {
                "order_id": str(order.id),
                "provider_order_id": order.provider_order_id,
                "amount_subtotal": str(order.amount_subtotal),
                "discount_amount": str(order.discount_amount),
                "amount_total": str(order.amount_total),
                "currency": order.currency,
                "status": order.status,
            },
            status=status.HTTP_201_CREATED,
        )


class CandidatePurchasesView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Candidate Commerce"], summary="List candidate's own payment history and entitlements")
    def get(self, request):
        orders = PaymentOrder.objects.filter(candidate=request.user).select_related("product")
        ents = Entitlement.objects.filter(candidate=request.user).select_related("assessment", "product")
        return Response(
            {
                "payments": [
                    {
                        "id": str(o.id),
                        "product_name": o.product.name,
                        "amount_total": str(o.amount_total),
                        "currency": o.currency,
                        "status": o.status,
                        "created_at": o.created_at.isoformat(),
                    }
                    for o in orders
                ],
                "entitlements": [_serialize_entitlement(e) for e in ents],
            }
        )


# --- Secure Webhook Endpoint ---
class StripeWebhookView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(tags=["Webhooks"], summary="Verified idempotent Stripe payment webhook")
    def post(self, request):
        secret = getattr(settings, "STRIPE_WEBHOOK_SECRET", "")
        sig_header = request.META.get("HTTP_STRIPE_SIGNATURE", "")
        raw_body = request.body
        verified = verify_stripe_webhook_signature(raw_body, sig_header, secret)

        event_id = str(request.data.get("id") or "")
        event_type = str(request.data.get("type") or "")
        if not event_id or not event_type:
            return Response(
                {"error": {"code": "invalid_payload", "message": "Missing event id or type."}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        evt, is_dup, msg = handle_stripe_webhook(
            event_id=event_id,
            event_type=event_type,
            payload=request.data if isinstance(request.data, dict) else {},
            signature_verified=verified,
        )
        if not verified:
            return Response(
                {"error": {"code": "invalid_signature", "message": msg}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({"event_id": evt.event_id, "duplicate": is_dup, "message": msg})


# --- Support Notes ---
class SupportNotesListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrSupport]

    @extend_schema(tags=["Support"], summary="List or create support troubleshooting notes")
    def get(self, request):
        qs = SupportNote.objects.select_related("candidate", "author").all()
        cand_id = request.query_params.get("candidate_id")
        if cand_id:
            qs = qs.filter(candidate_id=cand_id)
        return Response(
            {
                "results": [
                    {
                        "id": str(n.id),
                        "candidate_email": n.candidate.email,
                        "author_email": n.author.email if n.author else "system",
                        "category": n.category,
                        "note": n.note,
                        "escalated_to_admin": n.escalated_to_admin,
                        "created_at": n.created_at.isoformat(),
                    }
                    for n in qs[:100]
                ]
            }
        )

    def post(self, request):
        candidate = get_object_or_404(User, id=request.data.get("candidate_id"))
        note_text = str(request.data.get("note") or "").strip()
        if not note_text:
            return Response(
                {"error": {"code": "note_required", "message": "Support note text is required."}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        note = SupportNote.objects.create(
            candidate=candidate,
            author=request.user,
            category=str(request.data.get("category") or "GENERAL")[:40],
            note=note_text,
            escalated_to_admin=bool(request.data.get("escalated_to_admin", False)),
        )
        record_audit_event(
            action="SUPPORT_NOTE_CREATED",
            entity_type="SupportNote",
            entity_id=str(note.id),
            request=request,
            metadata={"candidate_email": candidate.email, "escalated": note.escalated_to_admin},
        )
        return Response({"id": str(note.id)}, status=status.HTTP_201_CREATED)


# --- Permission-Controlled Data Exports ---
class AdminDataExportView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(tags=["Data Exports"], summary="List export jobs")
    def get(self, request):
        jobs = DataExportJob.objects.select_related("requested_by").all()[:50]
        return Response(
            {
                "results": [
                    {
                        "id": str(j.id),
                        "export_type": j.export_type,
                        "file_format": j.file_format,
                        "de_identified": j.de_identified,
                        "row_count": j.row_count,
                        "requested_by": j.requested_by.email if j.requested_by else "system",
                        "created_at": j.created_at.isoformat(),
                    }
                    for j in jobs
                ]
            }
        )

    @extend_schema(tags=["Data Exports"], summary="Generate and download permission-controlled CSV export")
    def post(self, request):
        export_type = str(request.data.get("export_type") or "").strip().lower()
        de_identified = bool(request.data.get("de_identified", False))
        try:
            csv_data, row_count = build_export_csv(export_type, de_identified=de_identified)
        except ValueError as exc:
            return Response(
                {"error": {"code": "invalid_export_type", "message": str(exc)}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        job = DataExportJob.objects.create(
            export_type=export_type,
            file_format="CSV",
            de_identified=de_identified,
            status="COMPLETED",
            row_count=row_count,
            requested_by=request.user,
            expires_at=timezone.now() + timedelta(hours=24),
        )
        record_audit_event(
            action="DATA_EXPORT_GENERATED",
            entity_type="DataExportJob",
            entity_id=str(job.id),
            request=request,
            metadata={"export_type": export_type, "de_identified": de_identified, "row_count": row_count},
        )
        resp = HttpResponse(csv_data, content_type="text/csv")
        resp["Content-Disposition"] = f'attachment; filename="ptlens_{export_type}.csv"'
        return resp
