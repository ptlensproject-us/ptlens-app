import logging
from celery import shared_task
from django.conf import settings
from django.core.mail import EmailMultiAlternatives

logger = logging.getLogger(__name__)

EMAIL_TEMPLATES = {
    "payment_success": ("Payment Confirmed — PTLens", "Your payment of {amount} {currency} for {product_name} was confirmed."),
    "payment_failed": ("Payment Failed — PTLens", "Your payment attempt for {product_name} could not be completed. You may retry checkout anytime."),
    "access_granted": ("Assessment Access Granted — PTLens", "You now have access to {assessment_title}."),
    "access_extended": ("Assessment Access Extended — PTLens", "Your access to {assessment_title} has been extended."),
    "access_expiring": ("Assessment Access Expiring Soon — PTLens", "Your access to {assessment_title} is expiring soon."),
    "access_expired": ("Assessment Access Expired — PTLens", "Your access window for {assessment_title} has ended."),
    "assessment_completed": ("Assessment Submitted — PTLens", "Your attempt for {assessment_title} has been recorded."),
    "report_available": ("Your Report Is Ready — PTLens", "Your report for {assessment_title} is now available in your dashboard."),
    "refund_confirmation": ("Refund Processed — PTLens", "A refund has been processed for {product_name}."),
    "manual_access": ("Manual Access Assigned — PTLens", "An administrator granted you access to {assessment_title}."),
}


@shared_task(bind=True, max_retries=3, default_retry_delay=30, name="apps.notifications.email_service.send_transactional_email_task")
def send_transactional_email_task(self, template_key: str, recipient_email: str, context: dict | None = None):
    """Non-blocking transactional email sender with retries."""
    ctx = context or {}
    subject, body_tmpl = EMAIL_TEMPLATES.get(
        template_key, ("PTLens Notification", "You have a new update in your PTLens account.")
    )
    try:
        plain_body = body_tmpl.format(**ctx)
    except KeyError:
        plain_body = body_tmpl

    html_body = (
        f'<div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;padding:24px;'
        f'background:#FFFCFA;border:1px solid #EAE5EF;border-radius:14px;">'
        f'<h2 style="color:#6D35C7;margin:0 0 12px;">PTLens</h2>'
        f'<p style="color:#17152B;font-size:14px;line-height:22px;">{plain_body}</p>'
        f'<p style="color:#9995A7;font-size:12px;margin-top:24px;">PTLens Assessment &amp; Diagnostic Platform</p>'
        f'</div>'
    )
    try:
        msg = EmailMultiAlternatives(
            subject=subject,
            body=plain_body,
            from_email=getattr(settings, "DEFAULT_FROM_EMAIL", "no-reply@ptlens.local"),
            to=[recipient_email],
        )
        msg.attach_alternative(html_body, "text/html")
        msg.send(fail_silently=False)
        return {"status": "sent", "template": template_key}
    except Exception as exc:
        logger.warning("Transactional email failed (%s): %s", template_key, exc)
        raise self.retry(exc=exc)
