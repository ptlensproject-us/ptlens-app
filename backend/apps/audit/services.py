from typing import Any, Optional
from django.http import HttpRequest

from apps.common.utils import get_client_ip, get_user_agent
from .models import AuditLog


def record_audit_event(
    *,
    action: str,
    entity_type: str,
    entity_id: str = "",
    actor=None,
    request: Optional[HttpRequest] = None,
    ip_address: Optional[str] = None,
    reason: str = "",
    metadata: Optional[dict[str, Any]] = None,
) -> AuditLog:
    """Persist an immutable audit log entry."""
    resolved_actor = actor
    if resolved_actor is None and request is not None:
        user = getattr(request, "user", None)
        if user is not None and getattr(user, "is_authenticated", False):
            resolved_actor = user

    resolved_ip = ip_address if ip_address is not None else get_client_ip(request)
    user_agent = get_user_agent(request)

    return AuditLog.objects.create(
        actor=resolved_actor,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id else "",
        ip_address=resolved_ip,
        user_agent=user_agent,
        reason=reason,
        metadata=metadata or {},
    )
