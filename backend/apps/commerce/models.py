import uuid
from decimal import Decimal

from django.conf import settings
from django.db import models

from apps.common.models import TimeStampedUUIDModel


class Product(TimeStampedUUIDModel):
    """Commercial product kept strictly separate from Assessment content records."""

    code = models.CharField(max_length=40, unique=True, db_index=True)
    name = models.CharField(max_length=160)
    description = models.TextField(blank=True, default="")
    price = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    currency = models.CharField(max_length=8, default="USD")
    access_duration_days = models.PositiveIntegerField(null=True, blank=True)
    permitted_attempts = models.PositiveIntegerField(default=1)
    is_active = models.BooleanField(default=True, db_index=True)
    available_from = models.DateTimeField(null=True, blank=True)
    available_until = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "commerce_products"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.code}: {self.name}"


class ProductAssessmentMapping(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="assessment_mappings"
    )
    assessment = models.ForeignKey(
        "assessments.Assessment",
        on_delete=models.PROTECT,
        related_name="product_mappings",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "commerce_product_assessments"
        constraints = [
            models.UniqueConstraint(
                fields=["product", "assessment"],
                name="unique_product_assessment_mapping",
            )
        ]


class DiscountType(models.TextChoices):
    PERCENTAGE = "PERCENTAGE", "Percentage"
    FIXED = "FIXED", "Fixed Amount"


class Coupon(TimeStampedUUIDModel):
    code = models.CharField(max_length=40, unique=True, db_index=True)
    description = models.CharField(max_length=255, blank=True, default="")
    discount_type = models.CharField(
        max_length=16, choices=DiscountType.choices, default=DiscountType.PERCENTAGE
    )
    discount_value = models.DecimalField(max_digits=10, decimal_places=2)
    min_purchase_amount = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("0.00")
    )
    max_uses = models.PositiveIntegerField(null=True, blank=True)
    used_count = models.PositiveIntegerField(default=0)
    per_user_limit = models.PositiveIntegerField(default=1)
    valid_from = models.DateTimeField(null=True, blank=True)
    valid_until = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    applicable_products = models.ManyToManyField(
        Product, blank=True, related_name="coupons"
    )

    class Meta:
        db_table = "commerce_coupons"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.code} ({self.discount_type} {self.discount_value})"


class PaymentStatus(models.TextChoices):
    CREATED = "CREATED", "Created"
    PENDING = "PENDING", "Pending"
    SUCCESS = "SUCCESS", "Success"
    FAILED = "FAILED", "Failed"
    CANCELLED = "CANCELLED", "Cancelled"
    REFUNDED = "REFUNDED", "Refunded"


class PaymentOrder(TimeStampedUUIDModel):
    """Server-authoritative payment order; never stores raw card data."""

    candidate = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="payment_orders",
    )
    product = models.ForeignKey(
        Product, on_delete=models.PROTECT, related_name="payment_orders"
    )
    coupon = models.ForeignKey(
        Coupon,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="payment_orders",
    )
    provider = models.CharField(max_length=32, default="stripe")
    provider_order_id = models.CharField(max_length=160, blank=True, default="", db_index=True)
    provider_payment_id = models.CharField(max_length=160, blank=True, default="", db_index=True)
    amount_subtotal = models.DecimalField(max_digits=10, decimal_places=2)
    discount_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    amount_total = models.DecimalField(max_digits=10, decimal_places=2)
    currency = models.CharField(max_length=8, default="USD")
    status = models.CharField(
        max_length=20,
        choices=PaymentStatus.choices,
        default=PaymentStatus.CREATED,
        db_index=True,
    )
    idempotency_key = models.CharField(max_length=128, unique=True, db_index=True)
    failure_reason = models.TextField(blank=True, default="")
    paid_at = models.DateTimeField(null=True, blank=True)
    refunded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "commerce_payment_orders"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["candidate", "status"]),
            models.Index(fields=["status", "created_at"]),
        ]


class PaymentWebhookEvent(models.Model):
    """Idempotent audit log of incoming provider webhook events."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    provider = models.CharField(max_length=32, default="stripe")
    event_id = models.CharField(max_length=160, unique=True, db_index=True)
    event_type = models.CharField(max_length=120)
    payload = models.JSONField(default=dict)
    signature_verified = models.BooleanField(default=False)
    processed = models.BooleanField(default=False)
    error_message = models.TextField(blank=True, default="")
    received_at = models.DateTimeField(auto_now_add=True, db_index=True)
    processed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "commerce_webhook_events"
        ordering = ["-received_at"]


class EntitlementStatus(models.TextChoices):
    ACTIVE = "ACTIVE", "Active"
    EXPIRED = "EXPIRED", "Expired"
    REVOKED = "REVOKED", "Revoked"
    SUSPENDED = "SUSPENDED", "Suspended"


class EntitlementSource(models.TextChoices):
    PAYMENT = "PAYMENT", "Paid Checkout"
    MANUAL_GRANT = "MANUAL_GRANT", "Manual Admin Grant"
    FREE = "FREE", "Free Access"


class Entitlement(TimeStampedUUIDModel):
    """Server-enforced access grant linking candidate -> assessment."""

    candidate = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="entitlements",
    )
    assessment = models.ForeignKey(
        "assessments.Assessment",
        on_delete=models.PROTECT,
        related_name="entitlements",
    )
    product = models.ForeignKey(
        Product,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="entitlements",
    )
    payment_order = models.ForeignKey(
        PaymentOrder,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="entitlements",
    )
    source = models.CharField(
        max_length=24, choices=EntitlementSource.choices, default=EntitlementSource.PAYMENT
    )
    status = models.CharField(
        max_length=20,
        choices=EntitlementStatus.choices,
        default=EntitlementStatus.ACTIVE,
        db_index=True,
    )
    permitted_attempts = models.PositiveIntegerField(default=1)
    starts_at = models.DateTimeField()
    expires_at = models.DateTimeField(null=True, blank=True, db_index=True)
    granted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="granted_entitlements",
    )
    reason = models.TextField(blank=True, default="")

    class Meta:
        db_table = "commerce_entitlements"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["payment_order", "assessment"],
                condition=models.Q(payment_order__isnull=False),
                name="unique_entitlement_per_order_assessment",
            )
        ]
        indexes = [
            models.Index(fields=["candidate", "assessment", "status"]),
        ]


class SupportNote(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="support_notes",
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    category = models.CharField(max_length=40, default="GENERAL")
    note = models.TextField()
    escalated_to_admin = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "support_notes"
        ordering = ["-created_at"]


class DataExportJob(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    export_type = models.CharField(max_length=40)
    file_format = models.CharField(max_length=12, default="CSV")
    de_identified = models.BooleanField(default=False)
    filters = models.JSONField(default=dict, blank=True)
    status = models.CharField(max_length=20, default="COMPLETED")
    row_count = models.PositiveIntegerField(default=0)
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    expires_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "data_export_jobs"
        ordering = ["-created_at"]
