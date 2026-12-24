from celery import shared_task

from apps.attempts.models import AssessmentAttempt, AttemptStatus
from .services import compute_derived_features, run_diagnostic_processing, score_attempt


@shared_task(name="apps.scoring.tasks.process_submitted_attempt_pipeline_task")
def process_submitted_attempt_pipeline_task(attempt_id: str) -> dict:
    """Idempotent async pipeline: SCORING -> FEATURES -> DIAGNOSTICS.

    Each stage runs in its own transaction so a diagnostic error never erases
    a completed scoring calculation.
    """
    attempt = AssessmentAttempt.objects.filter(id=attempt_id).first()
    if not attempt or attempt.status not in (AttemptStatus.SUBMITTED, AttemptStatus.TIMED_OUT):
        return {"status": "skipped", "attempt_id": attempt_id}

    scoring_calc = score_attempt(attempt)
    feature_calc = compute_derived_features(attempt, scoring_calc=scoring_calc)
    diag_exec = run_diagnostic_processing(attempt)

    return {
        "status": "completed",
        "attempt_id": attempt_id,
        "scoring_id": str(scoring_calc.id),
        "feature_id": str(feature_calc.id),
        "diagnostic_id": str(diag_exec.id),
    }
