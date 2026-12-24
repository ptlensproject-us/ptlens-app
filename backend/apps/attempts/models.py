import uuid
from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.db import models

from apps.common.models import TimeStampedUUIDModel


class AttemptStatus(models.TextChoices):
    IN_PROGRESS = "IN_PROGRESS", "In Progress"
    SUBMITTED = "SUBMITTED", "Submitted"
    TIMED_OUT = "TIMED_OUT", "Timed Out"
    VOIDED = "VOIDED", "Voided"


class SubmissionType(models.TextChoices):
    MANUAL = "MANUAL", "Manual Candidate Submission"
    TIMEOUT = "TIMEOUT", "Server-Enforced Timeout"
    ADMIN_VOID = "ADMIN_VOID", "Administrative Void"


class AssessmentAttempt(TimeStampedUUIDModel):
    """Immutable-version-bound candidate assessment attempt with server-authoritative timing."""

    candidate = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="assessment_attempts",
    )
    assessment = models.ForeignKey(
        "assessments.Assessment",
        on_delete=models.PROTECT,
        related_name="attempts",
    )
    assessment_version = models.ForeignKey(
        "assessments.AssessmentVersion",
        on_delete=models.PROTECT,
        related_name="attempts",
    )
    attempt_number = models.PositiveIntegerField(default=1)
    status = models.CharField(
        max_length=20,
        choices=AttemptStatus.choices,
        default=AttemptStatus.IN_PROGRESS,
        db_index=True,
    )
    started_at = models.DateTimeField(db_index=True)
    duration_minutes = models.PositiveIntegerField(null=True, blank=True)
    deadline_at = models.DateTimeField(null=True, blank=True, db_index=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    timed_out_at = models.DateTimeField(null=True, blank=True)
    submission_type = models.CharField(
        max_length=20,
        choices=SubmissionType.choices,
        blank=True,
        default="",
    )
    current_question_index = models.PositiveIntegerField(default=0)
    last_activity_at = models.DateTimeField(null=True, blank=True, db_index=True)
    active_session_id = models.CharField(max_length=128, blank=True, default="")

    class Meta:
        db_table = "assessment_attempts"
        ordering = ["-started_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["candidate", "assessment_version", "attempt_number"],
                name="unique_candidate_assessment_version_attempt_num",
            )
        ]
        indexes = [
            models.Index(fields=["candidate", "status"]),
            models.Index(fields=["assessment_version", "status"]),
            models.Index(fields=["status", "deadline_at"]),
        ]

    def __str__(self) -> str:
        return f"Attempt({self.id}) {self.assessment_version} #{self.attempt_number} [{self.status}]"


class AttemptResponse(TimeStampedUUIDModel):
    """Current candidate response state per exact QuestionVersion within an Attempt.

    Historical changes are strictly preserved in AttemptResponseRevision and
    append-only AssessmentEvent records.
    """

    attempt = models.ForeignKey(
        AssessmentAttempt,
        on_delete=models.CASCADE,
        related_name="responses",
    )
    question_version = models.ForeignKey(
        "questions.QuestionVersion",
        on_delete=models.PROTECT,
        related_name="attempt_responses",
    )
    selected_option_keys = models.JSONField(default=list, blank=True)
    is_flagged = models.BooleanField(default=False)
    revision = models.PositiveIntegerField(default=1)
    last_client_event_id = models.CharField(max_length=128, blank=True, default="")

    class Meta:
        db_table = "attempt_responses"
        constraints = [
            models.UniqueConstraint(
                fields=["attempt", "question_version"],
                name="unique_response_per_attempt_question_version",
            )
        ]
        indexes = [
            models.Index(fields=["attempt", "question_version"]),
        ]

    def __str__(self) -> str:
        return f"Response({self.attempt_id}, qv={self.question_version_id}, rev={self.revision})"


class AttemptResponseRevision(models.Model):
    """Append-only immutable audit of every answer selection, change, and flag transition."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    attempt = models.ForeignKey(
        AssessmentAttempt,
        on_delete=models.CASCADE,
        related_name="response_revisions",
    )
    response = models.ForeignKey(
        AttemptResponse,
        on_delete=models.CASCADE,
        related_name="revisions",
    )
    question_version = models.ForeignKey(
        "questions.QuestionVersion",
        on_delete=models.PROTECT,
        related_name="+",
    )
    revision_number = models.PositiveIntegerField()
    previous_option_keys = models.JSONField(default=list, blank=True)
    new_option_keys = models.JSONField(default=list, blank=True)
    previous_is_flagged = models.BooleanField(default=False)
    new_is_flagged = models.BooleanField(default=False)
    client_event_id = models.CharField(max_length=128, blank=True, default="")
    client_timestamp = models.DateTimeField(null=True, blank=True)
    server_received_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "attempt_response_revisions"
        ordering = ["attempt", "server_received_at", "revision_number"]
        indexes = [
            models.Index(fields=["attempt", "question_version", "revision_number"]),
        ]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise PermissionDenied("Response revisions are append-only and immutable.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise PermissionDenied("Response revisions are immutable and cannot be deleted.")


class AttemptSession(models.Model):
    """Tracks browser sessions / tabs attached to an attempt for concurrency & recovery."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    attempt = models.ForeignKey(
        AssessmentAttempt,
        on_delete=models.CASCADE,
        related_name="sessions",
    )
    session_id = models.CharField(max_length=128, db_index=True)
    started_at = models.DateTimeField(auto_now_add=True)
    last_heartbeat_at = models.DateTimeField(auto_now=True)
    is_active = models.BooleanField(default=True)
    user_agent = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "attempt_sessions"
        constraints = [
            models.UniqueConstraint(
                fields=["attempt", "session_id"],
                name="unique_session_per_attempt",
            )
        ]


class AttemptStateHistory(models.Model):
    """Append-only lifecycle state transition log for an AssessmentAttempt."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    attempt = models.ForeignKey(
        AssessmentAttempt,
        on_delete=models.CASCADE,
        related_name="state_history",
    )
    from_status = models.CharField(max_length=20, blank=True, default="")
    to_status = models.CharField(max_length=20)
    reason = models.TextField(blank=True, default="")
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "attempt_state_history"
        ordering = ["created_at"]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise PermissionDenied("Attempt state history is append-only.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise PermissionDenied("Attempt state history is immutable.")
