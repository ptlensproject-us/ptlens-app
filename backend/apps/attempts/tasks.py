from celery import shared_task
from django.utils import timezone

from .models import AssessmentAttempt, AttemptStatus
from .services import enforce_deadline_if_expired


@shared_task(name="apps.attempts.tasks.finalize_expired_attempts_task")
def finalize_expired_attempts_task() -> int:
    """Idempotent periodic safety-net finalizer for expired IN_PROGRESS attempts."""
    expired_qs = AssessmentAttempt.objects.filter(
        status=AttemptStatus.IN_PROGRESS,
        deadline_at__isnull=False,
        deadline_at__lte=timezone.now(),
    )
    finalized = 0
    for attempt in expired_qs.iterator(chunk_size=100):
        if enforce_deadline_if_expired(attempt):
            finalized += 1
    return finalized
