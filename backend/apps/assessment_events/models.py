import uuid
from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.db import models


class AssessmentEvent(models.Model):
    """Append-only raw assessment telemetry event proof of concept.

    Historical events are never overwritten or deleted during normal operation.
    Duplicate submissions are prevented via (user, client_event_id) uniqueness.
    """

    class EventType(models.TextChoices):
        # Attempt lifecycle
        ATTEMPT_CREATED = "ATTEMPT_CREATED", "Attempt Created"
        ATTEMPT_STARTED = "ATTEMPT_STARTED", "Attempt Started"
        ATTEMPT_RESUMED = "ATTEMPT_RESUMED", "Attempt Resumed"
        ATTEMPT_SUBMITTED = "ATTEMPT_SUBMITTED", "Attempt Submitted"
        ATTEMPT_TIMED_OUT = "ATTEMPT_TIMED_OUT", "Attempt Timed Out"
        # Question interactions
        QUESTION_VIEWED = "QUESTION_VIEWED", "Question Viewed"
        ANSWER_SELECTED = "ANSWER_SELECTED", "Answer Selected"
        ANSWER_CHANGED = "ANSWER_CHANGED", "Answer Changed"
        QUESTION_FLAGGED = "QUESTION_FLAGGED", "Question Flagged"
        QUESTION_UNFLAGGED = "QUESTION_UNFLAGGED", "Question Unflagged"
        # Navigation
        QUESTION_NAVIGATED = "QUESTION_NAVIGATED", "Question Navigated"
        QUESTION_REVISITED = "QUESTION_REVISITED", "Question Revisited"
        # Session activity
        SESSION_STARTED = "SESSION_STARTED", "Session Started"
        SESSION_HEARTBEAT = "SESSION_HEARTBEAT", "Session Heartbeat"
        PAGE_VISIBILITY_CHANGED = "PAGE_VISIBILITY_CHANGED", "Page Visibility Changed"
        SESSION_INTERRUPTED = "SESSION_INTERRUPTED", "Session Interrupted"
        SESSION_RECONNECTED = "SESSION_RECONNECTED", "Session Reconnected"
        # Recovery & autosave
        AUTOSAVE_REQUESTED = "AUTOSAVE_REQUESTED", "Autosave Requested"
        AUTOSAVE_CONFIRMED = "AUTOSAVE_CONFIRMED", "Autosave Confirmed"
        AUTOSAVE_FAILED = "AUTOSAVE_FAILED", "Autosave Failed"
        SYNC_STARTED = "SYNC_STARTED", "Sync Started"
        SYNC_COMPLETED = "SYNC_COMPLETED", "Sync Completed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="assessment_events",
    )
    attempt_id = models.UUIDField(null=True, blank=True, db_index=True)
    event_type = models.CharField(
        max_length=40,
        choices=EventType.choices,
        db_index=True,
    )
    question_id = models.UUIDField(null=True, blank=True, db_index=True)
    payload = models.JSONField(default=dict, blank=True)
    client_event_id = models.CharField(max_length=128)
    client_timestamp = models.DateTimeField()
    server_received_at = models.DateTimeField(auto_now_add=True, db_index=True)
    sequence_number = models.PositiveIntegerField()

    class Meta:
        db_table = "assessment_events"
        ordering = ["attempt_id", "sequence_number", "server_received_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "client_event_id"],
                name="unique_user_client_event_id",
            )
        ]
        indexes = [
            models.Index(fields=["user", "server_received_at"]),
            models.Index(fields=["attempt_id", "sequence_number"]),
            models.Index(fields=["event_type", "server_received_at"]),
            models.Index(fields=["question_id", "server_received_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.event_type} (#{self.sequence_number}) [{self.client_event_id}]"

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise PermissionDenied(
                "Assessment events are append-only and cannot be overwritten."
            )
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise PermissionDenied(
            "Assessment events are append-only and cannot be deleted during normal operation."
        )
