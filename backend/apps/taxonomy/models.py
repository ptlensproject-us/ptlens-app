from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models

from apps.common.models import TimeStampedUUIDModel


class TagDimension(TimeStampedUUIDModel):
    """Configurable multidimensional tag category (e.g., Subject, Topic, Difficulty)."""

    class SelectionMode(models.TextChoices):
        SINGLE = "SINGLE", "Single value"
        MULTIPLE = "MULTIPLE", "Multiple values"

    code = models.SlugField(max_length=80, unique=True, db_index=True)
    name = models.CharField(max_length=120)
    description = models.TextField(blank=True, default="")
    selection_mode = models.CharField(
        max_length=16,
        choices=SelectionMode.choices,
        default=SelectionMode.MULTIPLE,
    )
    is_required_for_publish = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True, db_index=True)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "tag_dimensions"
        ordering = ["display_order", "name"]

    def __str__(self) -> str:
        return self.name


class TagValue(TimeStampedUUIDModel):
    """Individual tag value inside a TagDimension, supporting parent-child hierarchy."""

    dimension = models.ForeignKey(
        TagDimension,
        on_delete=models.PROTECT,
        related_name="values",
    )
    code = models.SlugField(max_length=100, db_index=True)
    label = models.CharField(max_length=160)
    description = models.TextField(blank=True, default="")
    parent = models.ForeignKey(
        "self",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="children",
    )
    is_active = models.BooleanField(default=True, db_index=True)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "tag_values"
        ordering = ["dimension__display_order", "display_order", "label"]
        constraints = [
            models.UniqueConstraint(
                fields=["dimension", "code"],
                name="unique_tag_value_per_dimension",
            )
        ]
        indexes = [
            models.Index(fields=["dimension", "is_active"]),
            models.Index(fields=["parent"]),
        ]

    def clean(self):
        if self.parent_id:
            if self.parent_id == self.id:
                raise ValidationError("A tag value cannot be its own parent.")
            if self.parent.dimension_id != self.dimension_id:
                raise ValidationError("Parent tag value must belong to the same dimension.")

    def __str__(self) -> str:
        return f"{self.dimension.code}:{self.label}"


class QuestionTagMapping(TimeStampedUUIDModel):
    """Maps a TagValue to a specific immutable QuestionVersion."""

    question_version = models.ForeignKey(
        "questions.QuestionVersion",
        on_delete=models.CASCADE,
        related_name="tag_mappings",
    )
    tag_value = models.ForeignKey(
        TagValue,
        on_delete=models.PROTECT,
        related_name="question_mappings",
    )
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_tag_mappings",
    )

    class Meta:
        db_table = "question_tag_mappings"
        constraints = [
            models.UniqueConstraint(
                fields=["question_version", "tag_value"],
                name="unique_question_version_tag",
            )
        ]
        indexes = [
            models.Index(fields=["question_version"]),
            models.Index(fields=["tag_value"]),
        ]

    def __str__(self) -> str:
        return f"{self.question_version_id} -> {self.tag_value_id}"
