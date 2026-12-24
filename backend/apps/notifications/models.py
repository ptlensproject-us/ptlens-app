import uuid
from django.conf import settings
from django.db import models


class NotificationCategory(models.TextChoices):
    SYSTEM = "SYSTEM", "System"
    CANDIDATE = "CANDIDATE", "Candidate"
    ASSESSMENT = "ASSESSMENT", "Assessment"
    QUESTION = "QUESTION", "Question Bank"
    SECURITY = "SECURITY", "Security"


class Notification(models.Model):
    """Database-backed user notification with persistent read state."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
        db_index=True,
    )
    category = models.CharField(
        max_length=24,
        choices=NotificationCategory.choices,
        default=NotificationCategory.SYSTEM,
        db_index=True,
    )
    title = models.CharField(max_length=160)
    message = models.TextField(blank=True, default="")
    link = models.CharField(max_length=255, blank=True, default="")
    is_read = models.BooleanField(default=False, db_index=True)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "notifications"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["recipient", "is_read", "created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.category}: {self.title}"
