from decimal import Decimal, ROUND_HALF_UP
from typing import Any

from django.db import transaction
from django.utils import timezone

from apps.assessment_events.models import AssessmentEvent
from apps.assessments.models import AssessmentItem
from apps.attempts.models import (
    AssessmentAttempt,
    AttemptResponse,
    AttemptResponseRevision,
    AttemptStatus,
)
from apps.questions.models import QuestionType
from .models import (
    AggregatedPerformance,
    CalculationType,
    CalculationVersion,
    DerivedFeature,
    DiagnosticConfigurationVersion,
    DiagnosticExecution,
    DiagnosticFinding,
    FeatureCalculation,
    FindingCategory,
    ItemEvaluationStatus,
    ItemResult,
    ProcessingStatus,
    ScoringCalculation,
)

QUANT_2 = Decimal("0.01")


def _pct(numerator: Decimal, denominator: Decimal) -> Decimal:
    if denominator <= Decimal("0.00"):
        return Decimal("0.00")
    return ((numerator / denominator) * Decimal("100.00")).quantize(
        QUANT_2, rounding=ROUND_HALF_UP
    )


def get_or_register_calc_version(
    code: str, version_number: str, calc_type: str, description: str, impl_ref: str
) -> CalculationVersion:
    obj, _ = CalculationVersion.objects.get_or_create(
        code=code,
        version_number=version_number,
        defaults={
            "calculation_type": calc_type,
            "description": description,
            "implementation_ref": impl_ref,
            "is_active": True,
        },
    )
    return obj


@transaction.atomic
def score_attempt(
    attempt: AssessmentAttempt,
    *,
    marks_map: dict[str, Decimal] | None = None,
    force_recalculate: bool = False,
    reason: str = "",
    actor=None,
) -> ScoringCalculation:
    """Precision-safe server-side scoring engine using exact administered QuestionVersions.

    - Preserves historical calculations on recalculation via `previous_calculation`.
    - Deduplicates multidimensional tag aggregation per (dimension, tag_value, question_version).
    - Uses Decimal ROUND_HALF_UP exclusively (no floating-point drift).
    """
    if attempt.status not in (AttemptStatus.SUBMITTED, AttemptStatus.TIMED_OUT):
        raise ValueError(
            f"Cannot score attempt in status '{attempt.status}'. Only SUBMITTED or TIMED_OUT attempts may be scored."
        )

    existing_latest = ScoringCalculation.objects.filter(
        attempt=attempt, is_latest=True, status=ProcessingStatus.COMPLETED
    ).first()
    if existing_latest and not force_recalculate:
        return existing_latest

    calc_version = get_or_register_calc_version(
        code="ptlens_core_scoring",
        version_number="1.0.0",
        calc_type=CalculationType.SCORING,
        description="Server-side exact-match scoring with Decimal precision and multidimensional taxonomy aggregation.",
        impl_ref="apps.scoring.services.score_attempt",
    )

    if existing_latest and force_recalculate:
        existing_latest.is_latest = False
        existing_latest.save(update_fields=["is_latest", "updated_at"])

    scoring_calc = ScoringCalculation.objects.create(
        attempt=attempt,
        assessment_version=attempt.assessment_version,
        calculation_version=calc_version,
        previous_calculation=existing_latest,
        status=ProcessingStatus.IN_PROGRESS,
        is_latest=True,
        reason=reason,
        triggered_by=actor,
    )

    items = list(
        AssessmentItem.objects.filter(assessment_version=attempt.assessment_version)
        .select_related("question", "question_version")
        .prefetch_related(
            "question_version__options",
            "question_version__tag_mappings__tag_value__dimension",
        )
        .order_by("display_order", "id")
    )
    responses_by_qv = {
        str(r.question_version_id): r
        for r in AttemptResponse.objects.filter(attempt=attempt)
    }

    raw_score = Decimal("0.00")
    max_score = Decimal("0.00")
    correct_count = 0
    incorrect_count = 0
    unanswered_count = 0

    # Aggregation accumulator keyed by (dimension_id, tag_value_id)
    # Tracking seen question_version_ids guarantees zero double-counting.
    agg_buckets: dict[tuple[str, str], dict[str, Any]] = {}

    for it in items:
        qv = it.question_version
        qv_id = str(qv.id)
        item_max = (
            Decimal(str(marks_map[qv_id])).quantize(QUANT_2, rounding=ROUND_HALF_UP)
            if marks_map and qv_id in marks_map
            else Decimal("1.00")
        )
        if item_max < Decimal("0.00"):
            item_max = Decimal("0.00")
        max_score += item_max

        correct_keys = sorted(
            o.option_key.upper() for o in qv.options.all() if o.is_correct
        )
        resp = responses_by_qv.get(qv_id)
        selected_keys = (
            sorted({str(k).strip().upper() for k in (resp.selected_option_keys or []) if str(k).strip()})
            if resp
            else []
        )

        if not selected_keys:
            eval_status = ItemEvaluationStatus.UNANSWERED
            marks_awarded = Decimal("0.00")
            unanswered_count += 1
        elif correct_keys and (
            selected_keys == correct_keys
            if it.question.question_type in (QuestionType.MCQ_SINGLE, QuestionType.TRUE_FALSE, QuestionType.MCQ_MULTI)
            else False
        ):
            eval_status = ItemEvaluationStatus.CORRECT
            marks_awarded = item_max
            correct_count += 1
        else:
            eval_status = ItemEvaluationStatus.INCORRECT
            marks_awarded = Decimal("0.00")
            incorrect_count += 1

        raw_score += marks_awarded

        ItemResult.objects.create(
            scoring_calculation=scoring_calc,
            attempt=attempt,
            question_version=qv,
            response=resp,
            status=eval_status,
            marks_awarded=marks_awarded,
            max_marks=item_max,
        )

        # Deduplicated multidimensional taxonomy aggregation
        for tm in qv.tag_mappings.all():
            tv = tm.tag_value
            dim = tv.dimension
            bucket_key = (str(dim.id), str(tv.id))
            bucket = agg_buckets.setdefault(
                bucket_key,
                {
                    "dimension": dim,
                    "tag_value": tv,
                    "seen_qvs": set(),
                    "total_questions": 0,
                    "answered_questions": 0,
                    "correct_count": 0,
                    "incorrect_count": 0,
                    "unanswered_count": 0,
                    "max_marks": Decimal("0.00"),
                    "marks_awarded": Decimal("0.00"),
                },
            )
            if qv_id in bucket["seen_qvs"]:
                continue
            bucket["seen_qvs"].add(qv_id)
            bucket["total_questions"] += 1
            bucket["max_marks"] += item_max
            bucket["marks_awarded"] += marks_awarded
            if eval_status == ItemEvaluationStatus.CORRECT:
                bucket["answered_questions"] += 1
                bucket["correct_count"] += 1
            elif eval_status == ItemEvaluationStatus.INCORRECT:
                bucket["answered_questions"] += 1
                bucket["incorrect_count"] += 1
            else:
                bucket["unanswered_count"] += 1

    for bucket in agg_buckets.values():
        AggregatedPerformance.objects.create(
            scoring_calculation=scoring_calc,
            dimension=bucket["dimension"],
            tag_value=bucket["tag_value"],
            total_questions=bucket["total_questions"],
            answered_questions=bucket["answered_questions"],
            correct_count=bucket["correct_count"],
            incorrect_count=bucket["incorrect_count"],
            unanswered_count=bucket["unanswered_count"],
            max_marks=bucket["max_marks"].quantize(QUANT_2, rounding=ROUND_HALF_UP),
            marks_awarded=bucket["marks_awarded"].quantize(QUANT_2, rounding=ROUND_HALF_UP),
            performance_percentage=_pct(bucket["marks_awarded"], bucket["max_marks"]),
        )

    scoring_calc.raw_score = raw_score.quantize(QUANT_2, rounding=ROUND_HALF_UP)
    scoring_calc.max_score = max_score.quantize(QUANT_2, rounding=ROUND_HALF_UP)
    scoring_calc.display_percentage = _pct(raw_score, max_score)
    scoring_calc.correct_count = correct_count
    scoring_calc.incorrect_count = incorrect_count
    scoring_calc.unanswered_count = unanswered_count
    scoring_calc.status = ProcessingStatus.COMPLETED
    scoring_calc.calculated_at = timezone.now()
    scoring_calc.save()
    return scoring_calc


@transaction.atomic
def compute_derived_features(
    attempt: AssessmentAttempt,
    scoring_calc: ScoringCalculation | None = None,
    force_recalculate: bool = False,
) -> FeatureCalculation:
    """Compute versioned derived behavioral & response features without mutating raw events."""
    existing = FeatureCalculation.objects.filter(
        attempt=attempt, is_latest=True, status=ProcessingStatus.COMPLETED
    ).first()
    if existing and not force_recalculate:
        return existing

    calc_version = get_or_register_calc_version(
        code="ptlens_core_features",
        version_number="1.0.0",
        calc_type=CalculationType.FEATURE,
        description="Extracts response, navigation, review, and timing features from immutable telemetry.",
        impl_ref="apps.scoring.services.compute_derived_features",
    )
    if existing and force_recalculate:
        existing.is_latest = False
        existing.save(update_fields=["is_latest", "updated_at"])

    fc = FeatureCalculation.objects.create(
        attempt=attempt,
        calculation_version=calc_version,
        status=ProcessingStatus.COMPLETED,
        is_latest=True,
        data_quality_notes=(
            "Elapsed attempt duration is server-authoritative UTC. "
            "Visibility/reconnection counts are telemetry signals and do not prove active reading."
        ),
    )

    events = list(AssessmentEvent.objects.filter(attempt_id=attempt.id))
    revisions_count = AttemptResponseRevision.objects.filter(attempt=attempt).count()
    responses = list(AttemptResponse.objects.filter(attempt=attempt))
    answered = sum(1 for r in responses if r.selected_option_keys)
    flagged = sum(1 for r in responses if r.is_flagged)
    total_q = attempt.assessment_version.question_count

    end_ts = attempt.submitted_at or attempt.timed_out_at
    elapsed_sec = (
        max(0, int((end_ts - attempt.started_at).total_seconds()))
        if end_ts and attempt.started_at
        else None
    )

    def count_type(evt_type: str) -> int:
        return sum(1 for e in events if e.event_type == evt_type)

    features = [
        ("answered_count", "response", {"value": answered}, "EXACT", "attempt_responses"),
        ("unanswered_count", "response", {"value": max(0, total_q - answered)}, "EXACT", "attempt_responses"),
        ("answer_revision_count", "response", {"value": revisions_count}, "EXACT", "attempt_response_revisions"),
        ("answer_change_events", "response", {"value": count_type(AssessmentEvent.EventType.ANSWER_CHANGED)}, "EXACT", "assessment_events"),
        ("question_viewed_count", "navigation", {"value": count_type(AssessmentEvent.EventType.QUESTION_VIEWED)}, "EXACT", "assessment_events"),
        ("question_revisit_count", "navigation", {"value": count_type(AssessmentEvent.EventType.QUESTION_REVISITED)}, "EXACT", "assessment_events"),
        ("flagged_question_count", "review", {"value": flagged}, "EXACT", "attempt_responses"),
        ("flag_transition_count", "review", {"value": count_type(AssessmentEvent.EventType.QUESTION_FLAGGED) + count_type(AssessmentEvent.EventType.QUESTION_UNFLAGGED)}, "EXACT", "assessment_events"),
        ("elapsed_seconds", "timing", {"value": elapsed_sec}, "SERVER_AUTHORITATIVE", "assessment_attempts"),
        ("session_interruption_count", "timing", {"value": count_type(AssessmentEvent.EventType.SESSION_INTERRUPTED)}, "SIGNAL_ONLY", "assessment_events"),
        ("reconnection_count", "timing", {"value": count_type(AssessmentEvent.EventType.SESSION_RECONNECTED)}, "SIGNAL_ONLY", "assessment_events"),
    ]
    if scoring_calc:
        features.append(
            ("display_percentage", "scoring", {"value": float(scoring_calc.display_percentage)}, "EXACT", "scoring_calculations")
        )

    for key, cat, val, quality, ref in features:
        DerivedFeature.objects.create(
            feature_calculation=fc,
            feature_key=key,
            category=cat,
            value_json=val,
            data_quality=quality,
            source_ref=ref,
        )
    return fc


def _evaluate_declarative_condition(metric_val: Decimal | None, op: str, threshold: Any) -> bool:
    """Safe declarative comparison engine. NEVER executes eval() or arbitrary code."""
    if metric_val is None:
        return False
    try:
        t = Decimal(str(threshold))
    except Exception:
        return False
    if op == "gte":
        return metric_val >= t
    if op == "lte":
        return metric_val <= t
    if op == "gt":
        return metric_val > t
    if op == "lt":
        return metric_val < t
    if op == "eq":
        return metric_val == t
    if op == "neq":
        return metric_val != t
    return False


@transaction.atomic
def run_diagnostic_processing(
    attempt: AssessmentAttempt,
    *,
    config_version: DiagnosticConfigurationVersion | None = None,
    force_reprocess: bool = False,
) -> DiagnosticExecution:
    """Evaluate structured diagnostic findings strictly from an approved config version.

    If no active approved configuration exists, completes with ZERO fabricated findings.
    """
    scoring_calc = score_attempt(attempt)
    feature_calc = compute_derived_features(attempt, scoring_calc=scoring_calc)

    existing = DiagnosticExecution.objects.filter(
        attempt=attempt, is_latest=True, status=ProcessingStatus.COMPLETED
    ).first()
    if existing and not force_reprocess:
        return existing

    if config_version is None:
        config_version = (
            DiagnosticConfigurationVersion.objects.filter(is_active=True)
            .order_by("-version_number", "-created_at")
            .first()
        )

    if existing and force_reprocess:
        existing.is_latest = False
        existing.save(update_fields=["is_latest", "updated_at"])

    execution = DiagnosticExecution.objects.create(
        attempt=attempt,
        scoring_calculation=scoring_calc,
        feature_calculation=feature_calc,
        config_version=config_version,
        status=ProcessingStatus.COMPLETED,
        is_latest=True,
    )

    if not config_version or not config_version.rules_json:
        return execution

    feature_map: dict[str, Decimal] = {}
    for f in feature_calc.features.all():
        v = f.value_json.get("value")
        if v is not None:
            try:
                feature_map[f.feature_key] = Decimal(str(v))
            except Exception:
                pass
    feature_map["raw_score"] = scoring_calc.raw_score
    feature_map["max_score"] = scoring_calc.max_score
    feature_map["display_percentage"] = scoring_calc.display_percentage

    valid_categories = {c.value for c in FindingCategory}
    for rule in config_version.rules_json:
        if not isinstance(rule, dict) or not rule.get("is_active", True):
            continue
        feature_key = rule.get("feature_key")
        op = rule.get("operator")
        threshold = rule.get("threshold")
        if not feature_key or op not in {"gte", "lte", "gt", "lt", "eq", "neq"}:
            continue
        metric_val = feature_map.get(feature_key)
        if _evaluate_declarative_condition(metric_val, op, threshold):
            cat = rule.get("category", FindingCategory.OBSERVATION)
            if cat not in valid_categories:
                cat = FindingCategory.OBSERVATION
            DiagnosticFinding.objects.create(
                execution=execution,
                attempt=attempt,
                rule_id=str(rule.get("rule_id", "rule"))[:80],
                rule_version=str(config_version.version_number),
                category=cat,
                title=str(rule.get("title", "Observation"))[:160],
                description=str(rule.get("description", "")),
                priority=int(rule.get("priority", 100)),
                source_features=[feature_key],
                supporting_values={feature_key: str(metric_val)},
            )
    return execution


def build_report_data_contract(attempt: AssessmentAttempt, include_item_status: bool = True) -> dict[str, Any]:
    """Structured report data contract separating measured results, findings, and recommendations.

    NEVER exposes correct answer keys or proprietary rule definitions.
    """
    scoring = ScoringCalculation.objects.filter(
        attempt=attempt, is_latest=True, status=ProcessingStatus.COMPLETED
    ).first()
    features = FeatureCalculation.objects.filter(
        attempt=attempt, is_latest=True, status=ProcessingStatus.COMPLETED
    ).first()
    diag = DiagnosticExecution.objects.filter(
        attempt=attempt, is_latest=True, status=ProcessingStatus.COMPLETED
    ).first()

    dimensions = []
    if scoring:
        for row in scoring.dimension_breakdowns.select_related("dimension", "tag_value"):
            dimensions.append(
                {
                    "dimension_code": row.dimension.code,
                    "dimension_name": row.dimension.name,
                    "tag_code": row.tag_value.code,
                    "tag_label": row.tag_value.label,
                    "total_questions": row.total_questions,
                    "answered_questions": row.answered_questions,
                    "correct_count": row.correct_count,
                    "incorrect_count": row.incorrect_count,
                    "unanswered_count": row.unanswered_count,
                    "marks_awarded": str(row.marks_awarded),
                    "max_marks": str(row.max_marks),
                    "performance_percentage": str(row.performance_percentage),
                }
            )

    findings = []
    recommendations = []
    if diag:
        for f in diag.findings.all():
            item = {
                "finding_id": str(f.id),
                "rule_id": f.rule_id,
                "rule_version": f.rule_version,
                "category": f.category,
                "title": f.title,
                "description": f.description,
                "priority": f.priority,
                "supporting_values": f.supporting_values,
            }
            if f.category == FindingCategory.NEXT_STEP:
                recommendations.append(item)
            else:
                findings.append(item)

    item_summary = []
    if include_item_status and scoring:
        for ir in scoring.item_results.select_related("question_version__question"):
            item_summary.append(
                {
                    "question_code": ir.question_version.question.question_code,
                    "status": ir.status,
                    "marks_awarded": str(ir.marks_awarded),
                    "max_marks": str(ir.max_marks),
                }
            )

    return {
        "generated_at": timezone.now().isoformat(),
        "assessment": {
            "id": str(attempt.assessment_id),
            "code": attempt.assessment.code,
            "title": attempt.assessment_version.title,
            "version_number": attempt.assessment_version.version_number,
        },
        "attempt": {
            "id": str(attempt.id),
            "attempt_number": attempt.attempt_number,
            "status": attempt.status,
            "started_at": attempt.started_at.isoformat(),
            "submitted_at": attempt.submitted_at.isoformat() if attempt.submitted_at else None,
        },
        "measured_results": {
            "available": scoring is not None,
            "raw_score": str(scoring.raw_score) if scoring else None,
            "max_score": str(scoring.max_score) if scoring else None,
            "display_percentage": str(scoring.display_percentage) if scoring else None,
            "correct_count": scoring.correct_count if scoring else None,
            "incorrect_count": scoring.incorrect_count if scoring else None,
            "unanswered_count": scoring.unanswered_count if scoring else None,
            "dimension_breakdowns": dimensions,
            "items": item_summary,
        },
        "interpretation": {
            "available": bool(diag and diag.config_version),
            "findings": findings,
        },
        "recommendations": recommendations,
        "provenance": {
            "scoring_version": f"{scoring.calculation_version.code}@{scoring.calculation_version.version_number}"
            if scoring
            else None,
            "feature_version": f"{features.calculation_version.code}@{features.calculation_version.version_number}"
            if features
            else None,
            "diagnostic_config_version": f"{diag.config_version.code}@v{diag.config_version.version_number}"
            if diag and diag.config_version
            else None,
        },
    }
