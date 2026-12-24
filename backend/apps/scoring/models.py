import uuid
from decimal import Decimal

from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.db import models

from apps.common.models import TimeStampedUUIDModel


class CalculationType(models.TextChoices):
    SCORING = "SCORING", "Assessment Scoring"
    FEATURE = "FEATURE", "Derived Feature Processing"
    DIAGNOSTIC = "DIAGNOSTIC", "Diagnostic Rule Processing"


class ProcessingStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    IN_PROGRESS = "IN_PROGRESS", "In Progress"
    COMPLETED = "COMPLETED", "Completed"
    FAILED = "FAILED", "Failed"


class ItemEvaluationStatus(models.TextChoices):
    CORRECT = "CORRECT", "Correct"
    INCORRECT = "INCORRECT", "Incorrect"
    UNANSWERED = "UNANSWERED", "Unanswered"


class FindingCategory(models.TextChoices):
    STRENGTH = "STRENGTH", "Strength"
    IMPROVEMENT_AREA = "IMPROVEMENT_AREA", "Improvement Area"
    OBSERVATION = "OBSERVATION", "Performance Observation"
    NEXT_STEP = "NEXT_STEP", "Recommended Next Step"


class CalculationVersion(TimeStampedUUIDModel):
    """Registry of immutable calculation algorithm versions for full reproducibility."""

    code = models.CharField(max_length=64, db_index=True)
    version_number = models.CharField(max_length=32)
    calculation_type = models.CharField(
        max_length=24, choices=CalculationType.choices, db_index=True
    )
    description = models.TextField(blank=True, default="")
    implementation_ref = models.CharField(max_length=160, blank=True, default="")
    is_active = models.BooleanField(default=True, db_index=True)
    change_notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "calculation_versions"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["code", "version_number"],
                name="unique_calculation_code_version",
            )
        ]

    def __str__(self) -> str:
        return f"{self.code}@{self.version_number} ({self.calculation_type})"


class ScoringCalculation(TimeStampedUUIDModel):
    """Versioned, auditable server-side scoring calculation for a finalized attempt."""

    attempt = models.ForeignKey(
        "attempts.AssessmentAttempt",
        on_delete=models.CASCADE,
        related_name="scoring_calculations",
    )
    assessment_version = models.ForeignKey(
        "assessments.AssessmentVersion",
        on_delete=models.PROTECT,
        related_name="scoring_calculations",
    )
    calculation_version = models.ForeignKey(
        CalculationVersion,
        on_delete=models.PROTECT,
        related_name="scoring_runs",
    )
    previous_calculation = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="recalculations",
    )
    status = models.CharField(
        max_length=20,
        choices=ProcessingStatus.choices,
        default=ProcessingStatus.PENDING,
        db_index=True,
    )
    is_latest = models.BooleanField(default=True, db_index=True)
    raw_score = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    max_score = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    display_percentage = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("0.00"))
    correct_count = models.PositiveIntegerField(default=0)
    incorrect_count = models.PositiveIntegerField(default=0)
    unanswered_count = models.PositiveIntegerField(default=0)
    reason = models.TextField(blank=True, default="")
    error_message = models.TextField(blank=True, default="")
    triggered_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    calculated_at = models.DateTimeField(null=True, blank=True, db_index=True)

    class Meta:
        db_table = "scoring_calculations"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["attempt", "is_latest"]),
            models.Index(fields=["status", "created_at"]),
        ]

    def __str__(self) -> str:
        return f"Scoring({self.attempt_id}, {self.raw_score}/{self.max_score}, {self.status})"


class ItemResult(models.Model):
    """Immutable item-level evaluation tied to the exact administered QuestionVersion."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    scoring_calculation = models.ForeignKey(
        ScoringCalculation,
        on_delete=models.CASCADE,
        related_name="item_results",
    )
    attempt = models.ForeignKey(
        "attempts.AssessmentAttempt",
        on_delete=models.CASCADE,
        related_name="item_results",
    )
    question_version = models.ForeignKey(
        "questions.QuestionVersion",
        on_delete=models.PROTECT,
        related_name="item_results",
    )
    response = models.ForeignKey(
        "attempts.AttemptResponse",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="item_results",
    )
    status = models.CharField(max_length=16, choices=ItemEvaluationStatus.choices)
    marks_awarded = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("0.00"))
    max_marks = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("1.00"))
    calculated_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "scoring_item_results"
        constraints = [
            models.UniqueConstraint(
                fields=["scoring_calculation", "question_version"],
                name="unique_item_result_per_calculation_qv",
            )
        ]


class AggregatedPerformance(models.Model):
    """Multidimensional taxonomy score breakdown reusing Phase 2 TagDimension & TagValue."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    scoring_calculation = models.ForeignKey(
        ScoringCalculation,
        on_delete=models.CASCADE,
        related_name="dimension_breakdowns",
    )
    dimension = models.ForeignKey(
        "taxonomy.TagDimension",
        on_delete=models.PROTECT,
        related_name="aggregated_performances",
    )
    tag_value = models.ForeignKey(
        "taxonomy.TagValue",
        on_delete=models.PROTECT,
        related_name="aggregated_performances",
    )
    total_questions = models.PositiveIntegerField(default=0)
    answered_questions = models.PositiveIntegerField(default=0)
    correct_count = models.PositiveIntegerField(default=0)
    incorrect_count = models.PositiveIntegerField(default=0)
    unanswered_count = models.PositiveIntegerField(default=0)
    max_marks = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    marks_awarded = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    performance_percentage = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("0.00"))

    class Meta:
        db_table = "scoring_aggregated_performance"
        constraints = [
            models.UniqueConstraint(
                fields=["scoring_calculation", "dimension", "tag_value"],
                name="unique_agg_perf_per_calc_dim_val",
            )
        ]


class FeatureCalculation(TimeStampedUUIDModel):
    """Versioned derived-feature processing run kept strictly separate from raw events."""

    attempt = models.ForeignKey(
        "attempts.AssessmentAttempt",
        on_delete=models.CASCADE,
        related_name="feature_calculations",
    )
    calculation_version = models.ForeignKey(
        CalculationVersion,
        on_delete=models.PROTECT,
        related_name="feature_runs",
    )
    status = models.CharField(
        max_length=20,
        choices=ProcessingStatus.choices,
        default=ProcessingStatus.COMPLETED,
    )
    is_latest = models.BooleanField(default=True, db_index=True)
    data_quality_notes = models.TextField(blank=True, default="")
    calculated_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "feature_calculations"
        ordering = ["-created_at"]


class DerivedFeature(models.Model):
    """Measured behavioral or response feature traceable to source telemetry and version."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    feature_calculation = models.ForeignKey(
        FeatureCalculation,
        on_delete=models.CASCADE,
        related_name="features",
    )
    feature_key = models.CharField(max_length=80, db_index=True)
    category = models.CharField(max_length=40, db_index=True)
    value_json = models.JSONField(default=dict)
    data_quality = models.CharField(max_length=40, default="EXACT")
    source_ref = models.CharField(max_length=120, blank=True, default="")

    class Meta:
        db_table = "derived_features"
        constraints = [
            models.UniqueConstraint(
                fields=["feature_calculation", "feature_key"],
                name="unique_feature_key_per_calc",
            )
        ]


class DiagnosticConfigurationVersion(TimeStampedUUIDModel):
    """Versioned declarative diagnostic rule configuration.

    Stores validated structured rule definitions ONLY — never executable Python
    or invented proprietary PTLens thresholds.
    """

    code = models.CharField(max_length=64, db_index=True)
    version_number = models.PositiveIntegerField(default=1)
    description = models.TextField(blank=True, default="")
    is_active = models.BooleanField(default=False, db_index=True)
    rules_json = models.JSONField(default=list, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )

    class Meta:
        db_table = "diagnostic_configuration_versions"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["code", "version_number"],
                name="unique_diag_config_code_version",
            )
        ]


class DiagnosticExecution(TimeStampedUUIDModel):
    """Auditable execution record linking scoring, features, and diagnostic config version."""

    attempt = models.ForeignKey(
        "attempts.AssessmentAttempt",
        on_delete=models.CASCADE,
        related_name="diagnostic_executions",
    )
    scoring_calculation = models.ForeignKey(
        ScoringCalculation,
        on_delete=models.PROTECT,
        related_name="diagnostic_executions",
    )
    feature_calculation = models.ForeignKey(
        FeatureCalculation,
        on_delete=models.PROTECT,
        related_name="diagnostic_executions",
    )
    config_version = models.ForeignKey(
        DiagnosticConfigurationVersion,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="executions",
    )
    status = models.CharField(
        max_length=20,
        choices=ProcessingStatus.choices,
        default=ProcessingStatus.COMPLETED,
    )
    is_latest = models.BooleanField(default=True, db_index=True)
    error_message = models.TextField(blank=True, default="")
    executed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "diagnostic_executions"
        ordering = ["-created_at"]


class DiagnosticFinding(models.Model):
    """Traceable structured finding produced from an approved diagnostic configuration."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    execution = models.ForeignKey(
        DiagnosticExecution,
        on_delete=models.CASCADE,
        related_name="findings",
    )
    attempt = models.ForeignKey(
        "attempts.AssessmentAttempt",
        on_delete=models.CASCADE,
        related_name="diagnostic_findings",
    )
    rule_id = models.CharField(max_length=80)
    rule_version = models.CharField(max_length=32, default="1")
    category = models.CharField(max_length=32, choices=FindingCategory.choices)
    title = models.CharField(max_length=160)
    description = models.TextField(blank=True, default="")
    priority = models.PositiveIntegerField(default=100)
    source_features = models.JSONField(default=list, blank=True)
    supporting_values = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "diagnostic_findings"
        ordering = ["priority", "created_at"]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise PermissionDenied("Diagnostic findings are immutable once recorded.")
        super().save(*args, **kwargs)


class ReportSnapshot(models.Model):
    """Immutable historical snapshot of a generated candidate report contract."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    attempt = models.ForeignKey(
        "attempts.AssessmentAttempt",
        on_delete=models.CASCADE,
        related_name="report_snapshots",
    )
    scoring_calculation = models.ForeignKey(
        ScoringCalculation,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="report_snapshots",
    )
    report_version = models.PositiveIntegerField(default=1)
    payload_json = models.JSONField(default=dict)
    generated_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "scoring_report_snapshots"
        ordering = ["-report_version", "-generated_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["attempt", "report_version"],
                name="unique_report_snapshot_version_per_attempt",
            )
        ]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise PermissionDenied("Report snapshots are immutable once generated.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise PermissionDenied("Report snapshots cannot be deleted.")
