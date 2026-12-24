import uuid
from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.db import models

from apps.common.models import TimeStampedUUIDModel


class QuestionStatus(models.TextChoices):
    DRAFT = "DRAFT", "Draft"
    REVIEW = "REVIEW", "In Review"
    APPROVED = "APPROVED", "Approved"
    RETIRED = "RETIRED", "Retired"


class QuestionType(models.TextChoices):
    MCQ_SINGLE = "MCQ_SINGLE", "Multiple Choice (Single Answer)"
    MCQ_MULTI = "MCQ_MULTI", "Multiple Choice (Multiple Answers)"
    TRUE_FALSE = "TRUE_FALSE", "True / False"


class Question(TimeStampedUUIDModel):
    """Stable permanent Question identity; substantive edits produce new QuestionVersions."""

    question_code = models.CharField(max_length=40, unique=True, db_index=True)
    question_type = models.CharField(
        max_length=24,
        choices=QuestionType.choices,
        default=QuestionType.MCQ_SINGLE,
    )
    status = models.CharField(
        max_length=20,
        choices=QuestionStatus.choices,
        default=QuestionStatus.DRAFT,
        db_index=True,
    )
    latest_version_number = models.PositiveIntegerField(default=1)
    current_version = models.ForeignKey(
        "QuestionVersion",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    published_version = models.ForeignKey(
        "QuestionVersion",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_questions",
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="updated_questions",
    )

    class Meta:
        db_table = "questions"
        ordering = ["-updated_at"]
        indexes = [
            models.Index(fields=["status", "updated_at"]),
            models.Index(fields=["question_type", "status"]),
        ]

    def __str__(self) -> str:
        return f"{self.question_code} ({self.status})"


class QuestionVersion(TimeStampedUUIDModel):
    """Immutable snapshot of question content and metadata once locked (approved/retired)."""

    question = models.ForeignKey(
        Question,
        on_delete=models.CASCADE,
        related_name="versions",
    )
    version_number = models.PositiveIntegerField()
    stem = models.TextField()
    description = models.TextField(blank=True, default="")
    explanation = models.TextField(blank=True, default="")
    reference_source = models.TextField(blank=True, default="")
    difficulty_label = models.CharField(max_length=40, blank=True, default="")
    status = models.CharField(
        max_length=20,
        choices=QuestionStatus.choices,
        default=QuestionStatus.DRAFT,
        db_index=True,
    )
    is_locked = models.BooleanField(default=False)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_question_versions",
    )
    submitted_at = models.DateTimeField(null=True, blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_question_versions",
    )

    class Meta:
        db_table = "question_versions"
        ordering = ["question", "-version_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["question", "version_number"],
                name="unique_question_version_number",
            )
        ]
        indexes = [
            models.Index(fields=["question", "status"]),
            models.Index(fields=["is_locked", "status"]),
        ]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            existing = QuestionVersion.objects.filter(pk=self.pk).values(
                "is_locked", "stem", "description", "explanation", "reference_source", "difficulty_label"
            ).first()
            if existing and existing["is_locked"]:
                if (
                    existing["stem"] != self.stem
                    or existing["description"] != self.description
                    or existing["explanation"] != self.explanation
                    or existing["reference_source"] != self.reference_source
                    or existing["difficulty_label"] != self.difficulty_label
                ):
                    raise PermissionDenied(
                        "Locked question versions are immutable. Create a new version for substantive edits."
                    )
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        if self.is_locked:
            raise PermissionDenied("Locked question versions cannot be deleted.")
        super().delete(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.question.question_code} v{self.version_number}"


class QuestionOption(models.Model):
    """Answer option bound to a specific QuestionVersion."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    question_version = models.ForeignKey(
        QuestionVersion,
        on_delete=models.CASCADE,
        related_name="options",
    )
    option_key = models.CharField(max_length=8)
    option_text = models.TextField()
    is_correct = models.BooleanField(default=False)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "question_options"
        ordering = ["display_order", "option_key"]
        constraints = [
            models.UniqueConstraint(
                fields=["question_version", "option_key"],
                name="unique_option_key_per_version",
            )
        ]

    def __str__(self) -> str:
        return f"{self.option_key}: {self.option_text[:40]}"


class QuestionAsset(models.Model):
    """Validated media attachment metadata bound to a QuestionVersion."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    question_version = models.ForeignKey(
        QuestionVersion,
        on_delete=models.CASCADE,
        related_name="assets",
    )
    file = models.FileField(upload_to="question_assets/%Y/%m/")
    original_filename = models.CharField(max_length=255)
    mime_type = models.CharField(max_length=120)
    file_size = models.PositiveIntegerField()
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "question_assets"
        ordering = ["-created_at"]


class QuestionReviewComment(models.Model):
    """Immutable workflow & review history entry for a QuestionVersion."""

    class Action(models.TextChoices):
        SUBMITTED = "SUBMITTED", "Submitted for Review"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected to Draft"
        RETIRED = "RETIRED", "Retired"
        COMMENT = "COMMENT", "Comment"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    question = models.ForeignKey(
        Question,
        on_delete=models.CASCADE,
        related_name="review_comments",
    )
    question_version = models.ForeignKey(
        QuestionVersion,
        on_delete=models.CASCADE,
        related_name="review_comments",
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    action = models.CharField(max_length=24, choices=Action.choices)
    comment = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "question_review_comments"
        ordering = ["-created_at"]


class QuestionImportJob(models.Model):
    """Tracks bulk CSV/Excel import previews, validations, and commits."""

    class Status(models.TextChoices):
        PREVIEW = "PREVIEW", "Preview"
        COMPLETED = "COMPLETED", "Completed"
        FAILED = "FAILED", "Failed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    filename = models.CharField(max_length=255)
    file_format = models.CharField(max_length=12)
    total_rows = models.PositiveIntegerField(default=0)
    valid_rows = models.PositiveIntegerField(default=0)
    imported_rows = models.PositiveIntegerField(default=0)
    error_count = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PREVIEW)
    errors = models.JSONField(default=list, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "question_import_jobs"
        ordering = ["-created_at"]
