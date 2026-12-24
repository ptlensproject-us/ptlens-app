import uuid
from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.db import models

from apps.common.models import TimeStampedUUIDModel


class AssessmentStatus(models.TextChoices):
    DRAFT = "DRAFT", "Draft"
    PUBLISHED = "PUBLISHED", "Published"
    ARCHIVED = "ARCHIVED", "Archived"


class ReportReleaseMode(models.TextChoices):
    IMMEDIATE = "IMMEDIATE", "Immediate on submit"
    MANUAL = "MANUAL", "Manual administrator release"
    DELAYED = "DELAYED", "Delayed release"


class Assessment(TimeStampedUUIDModel):
    """Stable permanent Assessment identity supporting immutable published versions."""

    code = models.CharField(max_length=40, unique=True, db_index=True)
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default="")
    instructions = models.TextField(blank=True, default="")
    status = models.CharField(
        max_length=20,
        choices=AssessmentStatus.choices,
        default=AssessmentStatus.DRAFT,
        db_index=True,
    )
    latest_version_number = models.PositiveIntegerField(default=1)
    current_version = models.ForeignKey(
        "AssessmentVersion",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    published_version = models.ForeignKey(
        "AssessmentVersion",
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
        related_name="created_assessments",
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="updated_assessments",
    )

    class Meta:
        db_table = "assessments"
        ordering = ["-updated_at"]

    def __str__(self) -> str:
        return f"{self.code}: {self.title}"


class AssessmentVersion(TimeStampedUUIDModel):
    """Immutable snapshot of an Assessment configuration and its exact QuestionVersions."""

    assessment = models.ForeignKey(
        Assessment,
        on_delete=models.CASCADE,
        related_name="versions",
    )
    version_number = models.PositiveIntegerField()
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default="")
    instructions = models.TextField(blank=True, default="")
    question_count = models.PositiveIntegerField(default=0)
    duration_minutes = models.PositiveIntegerField(null=True, blank=True)
    permitted_attempts = models.PositiveIntegerField(default=1)
    access_start = models.DateTimeField(null=True, blank=True)
    access_end = models.DateTimeField(null=True, blank=True)
    randomize_questions = models.BooleanField(default=False)
    randomize_options = models.BooleanField(default=False)
    report_release_mode = models.CharField(
        max_length=20,
        choices=ReportReleaseMode.choices,
        default=ReportReleaseMode.IMMEDIATE,
    )
    status = models.CharField(
        max_length=20,
        choices=AssessmentStatus.choices,
        default=AssessmentStatus.DRAFT,
        db_index=True,
    )
    is_locked = models.BooleanField(default=False)
    published_at = models.DateTimeField(null=True, blank=True)
    published_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="published_assessment_versions",
    )

    class Meta:
        db_table = "assessment_versions"
        ordering = ["assessment", "-version_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["assessment", "version_number"],
                name="unique_assessment_version_number",
            )
        ]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            existing = (
                AssessmentVersion.objects.filter(pk=self.pk)
                .values(
                    "is_locked",
                    "title",
                    "description",
                    "instructions",
                    "duration_minutes",
                    "permitted_attempts",
                    "randomize_questions",
                    "randomize_options",
                    "report_release_mode",
                )
                .first()
            )
            if existing and existing["is_locked"]:
                if any(
                    getattr(self, field) != existing[field]
                    for field in (
                        "title",
                        "description",
                        "instructions",
                        "duration_minutes",
                        "permitted_attempts",
                        "randomize_questions",
                        "randomize_options",
                        "report_release_mode",
                    )
                ):
                    raise PermissionDenied(
                        "Published assessment versions are immutable. Create a new version to edit."
                    )
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        if self.is_locked:
            raise PermissionDenied("Published assessment versions cannot be deleted.")
        super().delete(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.assessment.code} v{self.version_number}"


class AssessmentItem(models.Model):
    """Links an exact QuestionVersion to an AssessmentVersion in deterministic order."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    assessment_version = models.ForeignKey(
        AssessmentVersion,
        on_delete=models.CASCADE,
        related_name="items",
    )
    question = models.ForeignKey(
        "questions.Question",
        on_delete=models.PROTECT,
        related_name="assessment_items",
    )
    question_version = models.ForeignKey(
        "questions.QuestionVersion",
        on_delete=models.PROTECT,
        related_name="assessment_items",
    )
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "assessment_items"
        ordering = ["display_order", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["assessment_version", "question"],
                name="unique_question_per_assessment_version",
            )
        ]

    def __str__(self) -> str:
        return f"{self.assessment_version} #{self.display_order}"
