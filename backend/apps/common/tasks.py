import logging
from celery import shared_task
from django.utils import timezone

logger = logging.getLogger(__name__)


@shared_task(name="apps.common.tasks.heartbeat_task")
def heartbeat_task() -> dict:
    """Periodic Celery Beat foundation task confirming worker connectivity."""
    now = timezone.now().isoformat()
    logger.info("PTLens Celery heartbeat executed at %s", now)
    return {"status": "ok", "timestamp": now}
