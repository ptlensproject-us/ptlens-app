from django.urls import path
from .views import (
    AdminCommerceAnalyticsView,
    AdminCouponListCreateView,
    AdminDataExportView,
    AdminEntitlementListGrantView,
    AdminEntitlementRevokeView,
    AdminPaymentListView,
    AdminProductListCreateView,
    CandidateCheckoutView,
    CandidateProductListView,
    CandidatePurchasesView,
    StripeWebhookView,
    SupportNotesListCreateView,
)

urlpatterns = [
    # Admin Commerce & Ops
    path("admin/products/", AdminProductListCreateView.as_view(), name="admin-products"),
    path("admin/coupons/", AdminCouponListCreateView.as_view(), name="admin-coupons"),
    path("admin/payments/", AdminPaymentListView.as_view(), name="admin-payments"),
    path("admin/entitlements/", AdminEntitlementListGrantView.as_view(), name="admin-entitlements"),
    path(
        "admin/entitlements/<uuid:entitlement_id>/revoke/",
        AdminEntitlementRevokeView.as_view(),
        name="admin-entitlement-revoke",
    ),
    path("admin/analytics/commerce/", AdminCommerceAnalyticsView.as_view(), name="admin-commerce-analytics"),
    path("admin/exports/", AdminDataExportView.as_view(), name="admin-data-exports"),
    path("admin/support/notes/", SupportNotesListCreateView.as_view(), name="admin-support-notes"),
    # Candidate Storefront
    path("commerce/products/", CandidateProductListView.as_view(), name="candidate-products"),
    path("commerce/checkout/", CandidateCheckoutView.as_view(), name="candidate-checkout"),
    path("commerce/purchases/", CandidatePurchasesView.as_view(), name="candidate-purchases"),
    # Verified Webhooks
    path("webhooks/payments/stripe/", StripeWebhookView.as_view(), name="stripe-webhook"),
]
