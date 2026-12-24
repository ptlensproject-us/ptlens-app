import uuid
from datetime import timedelta
from typing import Any

from django.db import IntegrityError, models, transaction
from django.db.models import Max
from django.utils import timezone

from apps.assessment_events.models import AssessmentEvent
from apps.assessments.models import Assessment, AssessmentItem, AssessmentStatus
from apps.questions.models import QuestionType
from .models import (
    AssessmentAttempt,
    AttemptResponse,
    AttemptResponseRevision,
    AttemptSession,
    AttemptStateHistory,
    AttemptStatus,
    SubmissionType,
)


def next_event_sequence(attempt_id: uuid.UUID | None) -> int:
    if not attempt_id:
        return 1
    max_seq = (
        AssessmentEvent.objects.filter(attempt_id=attempt_id).aggregate(m=Max("sequence_number"))["m"]
        or 0
    )
    return max_seq + 1


def remaining_seconds(attempt: AssessmentAttempt) -> int | None:
    if attempt.deadline_at is None:
        return None
    if attempt.status != AttemptStatus.IN_PROGRESS:
        return 0
    delta = (attempt.deadline_at - timezone.now()).total_seconds()
    return max(0, int(delta))


def check_assessment_eligibility(candidate, assessment: Assessment) -> dict[str, Any]:
    """Server-side eligibility check.

    Designed as a clean abstraction so Phase 5 commerce entitlements can plug
    into this function without changing the attempt execution engine.
    """
    if getattr(candidate, "is_suspended", False) or not getattr(candidate, "is_active", True):
        return {
            "eligible": False,
            "reason": "Account is inactive or suspended.",
            "code": "account_suspended",
        }

    pub_ver = assessment.published_version
    if assessment.status != AssessmentStatus.PUBLISHED or not pub_ver:
        return {
            "eligible": False,
            "reason": "Assessment is not currently published.",
            "code": "not_published",
        }

    now = timezone.now()
    if pub_ver.access_start and now < pub_ver.access_start:
        return {
            "eligible": False,
            "reason": "Assessment availability window has not started yet.",
            "code": "before_window",
        }
    if pub_ver.access_end and now > pub_ver.access_end:
        return {
            "eligible": False,
            "reason": "Assessment availability window has ended.",
            "code": "after_window",
        }

    # Phase 5 commercial entitlement gate (backward-compatible if no active product maps to assessment)
    from apps.commerce.models import Entitlement, EntitlementStatus, ProductAssessmentMapping

    has_commercial_product = ProductAssessmentMapping.objects.filter(
        assessment=assessment, product__is_active=True
    ).exists()
    effective_permitted_attempts = pub_ver.permitted_attempts
    if has_commercial_product:
        active_ent = (
            Entitlement.objects.filter(
                candidate=candidate,
                assessment=assessment,
                status=EntitlementStatus.ACTIVE,
            )
            .filter(models.Q(expires_at__isnull=True) | models.Q(expires_at__gt=now))
            .order_by("-permitted_attempts")
            .first()
        )
        if not active_ent:
            return {
                "eligible": False,
                "reason": "Purchase or active entitlement is required to access this assessment.",
                "code": "entitlement_required",
            }
        effective_permitted_attempts = active_ent.permitted_attempts

    attempts_qs = AssessmentAttempt.objects.filter(
        candidate=candidate, assessment_version=pub_ver
    )
    in_progress = attempts_qs.filter(status=AttemptStatus.IN_PROGRESS).first()
    if in_progress:
        # Check if that in-progress attempt has actually timed out
        enforce_deadline_if_expired(in_progress)
        in_progress.refresh_from_db()
        if in_progress.status == AttemptStatus.IN_PROGRESS:
            return {
                "eligible": True,
                "action": "RESUME",
                "resume_attempt_id": str(in_progress.id),
                "attempts_used": attempts_qs.count(),
                "permitted_attempts": effective_permitted_attempts,
            }

    used_count = attempts_qs.exclude(status=AttemptStatus.VOIDED).count()
    if used_count >= effective_permitted_attempts:
        return {
            "eligible": False,
            "reason": "All permitted attempts have been used.",
            "code": "attempt_limit_reached",
            "attempts_used": used_count,
            "permitted_attempts": effective_permitted_attempts,
        }

    return {
        "eligible": True,
        "action": "START",
        "resume_attempt_id": None,
        "attempts_used": used_count,
        "permitted_attempts": effective_permitted_attempts,
    }


@transaction.atomic
def record_telemetry_event(
    *,
    user,
    attempt: AssessmentAttempt | None,
    event_type: str,
    client_event_id: str,
    question_id=None,
    client_timestamp=None,
    sequence_number: int | None = None,
    payload: dict[str, Any] | None = None,
) -> tuple[AssessmentEvent | None, bool]:
    """Append-only idempotent event writer.

    Returns (event_or_existing, created_bool).
    """
    existing = AssessmentEvent.objects.filter(
        user=user, client_event_id=client_event_id
    ).first()
    if existing:
        return existing, False

    attempt_id = attempt.id if attempt else None
    seq = sequence_number if (sequence_number and sequence_number > 0) else next_event_sequence(attempt_id)
    ts = client_timestamp or timezone.now()

    try:
        event = AssessmentEvent.objects.create(
            user=user,
            attempt_id=attempt_id,
            event_type=event_type,
            question_id=question_id,
            payload=payload or {},
            client_event_id=client_event_id[:128],
            client_timestamp=ts,
            sequence_number=seq,
        )
        return event, True
    except IntegrityError:
        existing = AssessmentEvent.objects.filter(
            user=user, client_event_id=client_event_id
        ).first()
        return existing, False


@transaction.atomic
def enforce_deadline_if_expired(attempt: AssessmentAttempt) -> bool:
    """Request-time server-authoritative deadline check.

    Locks row when transitioning to TIMED_OUT to remain race-safe alongside
    periodic Celery cleanup tasks and manual submit requests.
    """
    if attempt.status != AttemptStatus.IN_PROGRESS or not attempt.deadline_at:
        return False
    now = timezone.now()
    if now < attempt.deadline_at:
        return False

    locked = (
        AssessmentAttempt.objects.select_for_update()
        .filter(id=attempt.id)
        .first()
    )
    if not locked or locked.status != AttemptStatus.IN_PROGRESS:
        return False

    locked.status = AttemptStatus.TIMED_OUT
    locked.timed_out_at = now
    locked.submission_type = SubmissionType.TIMEOUT
    locked.last_activity_at = now
    locked.save(update_fields=["status", "timed_out_at", "submission_type", "last_activity_at", "updated_at"])

    AttemptStateHistory.objects.create(
        attempt=locked,
        from_status=AttemptStatus.IN_PROGRESS,
        to_status=AttemptStatus.TIMED_OUT,
        reason="Server-authoritative deadline elapsed.",
        actor=None,
    )
    record_telemetry_event(
        user=locked.candidate,
        attempt=locked,
        event_type=AssessmentEvent.EventType.ATTEMPT_TIMED_OUT,
        client_event_id=f"srv-timeout-{locked.id}",
        client_timestamp=now,
        payload={"deadline_at": locked.deadline_at.isoformat()},
    )
    attempt.status = locked.status
    attempt.timed_out_at = locked.timed_out_at
    attempt.submission_type = locked.submission_type
    return True


@transaction.atomic
def start_or_resume_attempt(candidate, assessment: Assessment, session_id: str = "", user_agent: str = ""):
    """Transaction-safe start/resume preventing accidental double-click duplicates."""
    eligibility = check_assessment_eligibility(candidate, assessment)
    if not eligibility["eligible"]:
        return None, False, eligibility

    pub_ver = assessment.published_version
    now = timezone.now()

    if eligibility.get("action") == "RESUME" and eligibility.get("resume_attempt_id"):
        attempt = AssessmentAttempt.objects.select_for_update().get(
            id=eligibility["resume_attempt_id"]
        )
        attempt.last_activity_at = now
        if session_id:
            attempt.active_session_id = session_id
            AttemptSession.objects.update_or_create(
                attempt=attempt,
                session_id=session_id[:128],
                defaults={"is_active": True, "user_agent": user_agent[:255]},
            )
        attempt.save(update_fields=["last_activity_at", "active_session_id", "updated_at"])
        record_telemetry_event(
            user=candidate,
            attempt=attempt,
            event_type=AssessmentEvent.EventType.ATTEMPT_RESUMED,
            client_event_id=f"srv-resume-{attempt.id}-{uuid.uuid4().hex[:10]}",
            client_timestamp=now,
            payload={"session_id": session_id},
        )
        return attempt, False, eligibility

    attempt_num = (
        AssessmentAttempt.objects.filter(
            candidate=candidate, assessment_version=pub_ver
        ).count()
        + 1
    )
    deadline_at = (
        now + timedelta(minutes=pub_ver.duration_minutes)
        if pub_ver.duration_minutes
        else None
    )

    attempt = AssessmentAttempt.objects.create(
        candidate=candidate,
        assessment=assessment,
        assessment_version=pub_ver,
        attempt_number=attempt_num,
        status=AttemptStatus.IN_PROGRESS,
        started_at=now,
        duration_minutes=pub_ver.duration_minutes,
        deadline_at=deadline_at,
        last_activity_at=now,
        active_session_id=session_id[:128],
    )
    if session_id:
        AttemptSession.objects.create(
            attempt=attempt,
            session_id=session_id[:128],
            is_active=True,
            user_agent=user_agent[:255],
        )

    AttemptStateHistory.objects.create(
        attempt=attempt,
        from_status="",
        to_status=AttemptStatus.IN_PROGRESS,
        reason="Candidate started assessment.",
        actor=candidate,
    )
    record_telemetry_event(
        user=candidate,
        attempt=attempt,
        event_type=AssessmentEvent.EventType.ATTEMPT_CREATED,
        client_event_id=f"srv-create-{attempt.id}",
        client_timestamp=now,
        sequence_number=1,
        payload={"assessment_version_id": str(pub_ver.id), "attempt_number": attempt_num},
    )
    record_telemetry_event(
        user=candidate,
        attempt=attempt,
        event_type=AssessmentEvent.EventType.ATTEMPT_STARTED,
        client_event_id=f"srv-start-{attempt.id}",
        client_timestamp=now,
        sequence_number=2,
        payload={"duration_minutes": pub_ver.duration_minutes},
    )
    return attempt, True, eligibility


@transaction.atomic
def save_attempt_response(
    *,
    attempt: AssessmentAttempt,
    question_version_id: str,
    selected_option_keys: list[str] | None,
    is_flagged: bool | None,
    expected_revision: int | None,
    client_event_id: str,
    client_timestamp=None,
    current_question_index: int | None = None,
) -> tuple[dict[str, Any], int]:
    """Validate and persist response with optimistic concurrency & immutable revision history.

    Returns (response_payload, http_status_code).
    """
    locked_attempt = AssessmentAttempt.objects.select_for_update().get(id=attempt.id)
    if enforce_deadline_if_expired(locked_attempt):
        return (
            {
                "error": {
                    "code": "attempt_timed_out",
                    "message": "The assessment deadline has elapsed and responses are locked.",
                    "details": {"status": AttemptStatus.TIMED_OUT},
                }
            },
            409,
        )

    if locked_attempt.status != AttemptStatus.IN_PROGRESS:
        return (
            {
                "error": {
                    "code": "attempt_locked",
                    "message": f"Attempt is {locked_attempt.status} and cannot be modified.",
                    "details": {"status": locked_attempt.status},
                }
            },
            409,
        )

    item = (
        AssessmentItem.objects.select_related("question", "question_version")
        .prefetch_related("question_version__options")
        .filter(
            assessment_version=locked_attempt.assessment_version,
            question_version_id=question_version_id,
        )
        .first()
    )
    if not item:
        return (
            {
                "error": {
                    "code": "invalid_question_version",
                    "message": "Question version does not belong to this assessment attempt.",
                    "details": {},
                }
            },
            400,
        )

    qv = item.question_version
    valid_keys = {o.option_key.upper() for o in qv.options.all()}

    normalized_keys: list[str] | None = None
    if selected_option_keys is not None:
        normalized_keys = sorted(
            {str(k).strip().upper() for k in selected_option_keys if str(k).strip()}
        )
        invalid_keys = [k for k in normalized_keys if k not in valid_keys]
        if invalid_keys:
            return (
                {
                    "error": {
                        "code": "invalid_option",
                        "message": f"Invalid option key(s): {', '.join(invalid_keys)}.",
                        "details": {"invalid_options": invalid_keys},
                    }
                },
                400,
            )
        if item.question.question_type in (QuestionType.MCQ_SINGLE, QuestionType.TRUE_FALSE) and len(normalized_keys) > 1:
            return (
                {
                    "error": {
                        "code": "single_answer_only",
                        "message": "Only one option may be selected for single-answer questions.",
                        "details": {},
                    }
                },
                400,
            )

    existing_resp = (
        AttemptResponse.objects.select_for_update()
        .filter(attempt=locked_attempt, question_version=qv)
        .first()
    )

    # Idempotency check if same client_event_id already processed
    if existing_resp and client_event_id and existing_resp.last_client_event_id == client_event_id:
        return (
            {
                "duplicate": True,
                "response_id": str(existing_resp.id),
                "question_version_id": str(qv.id),
                "selected_option_keys": existing_resp.selected_option_keys,
                "is_flagged": existing_resp.is_flagged,
                "revision": existing_resp.revision,
                "server_remaining_seconds": remaining_seconds(locked_attempt),
                "saved_at": existing_resp.updated_at.isoformat(),
            },
            200,
        )

    # Optimistic concurrency control
    current_rev = existing_resp.revision if existing_resp else 0
    if expected_revision is not None and expected_revision != current_rev:
        return (
            {
                "error": {
                    "code": "revision_conflict",
                    "message": "A newer response revision exists on the server. Reload before saving.",
                    "details": {
                        "server_revision": current_rev,
                        "expected_revision": expected_revision,
                        "server_option_keys": existing_resp.selected_option_keys if existing_resp else [],
                        "server_is_flagged": existing_resp.is_flagged if existing_resp else False,
                    },
                }
            },
            409,
        )

    now = timezone.now()
    prev_keys = list(existing_resp.selected_option_keys) if existing_resp else []
    prev_flagged = bool(existing_resp.is_flagged) if existing_resp else False
    new_keys = normalized_keys if normalized_keys is not None else prev_keys
    new_flagged = bool(is_flagged) if is_flagged is not None else prev_flagged
    next_rev = current_rev + 1

    if existing_resp:
        existing_resp.selected_option_keys = new_keys
        existing_resp.is_flagged = new_flagged
        existing_resp.revision = next_rev
        existing_resp.last_client_event_id = client_event_id[:128]
        existing_resp.save(
            update_fields=["selected_option_keys", "is_flagged", "revision", "last_client_event_id", "updated_at"]
        )
        resp_obj = existing_resp
    else:
        resp_obj = AttemptResponse.objects.create(
            attempt=locked_attempt,
            question_version=qv,
            selected_option_keys=new_keys,
            is_flagged=new_flagged,
            revision=next_rev,
            last_client_event_id=client_event_id[:128],
        )

    AttemptResponseRevision.objects.create(
        attempt=locked_attempt,
        response=resp_obj,
        question_version=qv,
        revision_number=next_rev,
        previous_option_keys=prev_keys,
        new_option_keys=new_keys,
        previous_is_flagged=prev_flagged,
        new_is_flagged=new_flagged,
        client_event_id=client_event_id[:128],
        client_timestamp=client_timestamp or now,
    )

    locked_attempt.last_activity_at = now
    update_fields = ["last_activity_at", "updated_at"]
    if current_question_index is not None and current_question_index >= 0:
        locked_attempt.current_question_index = current_question_index
        update_fields.append("current_question_index")
    locked_attempt.save(update_fields=update_fields)

    # Emit append-only telemetry events without overwriting history
    evt_base = client_event_id or f"resp-{resp_obj.id}-r{next_rev}"
    if normalized_keys is not None and new_keys != prev_keys:
        evt_type = (
            AssessmentEvent.EventType.ANSWER_CHANGED
            if prev_keys
            else AssessmentEvent.EventType.ANSWER_SELECTED
        )
        record_telemetry_event(
            user=locked_attempt.candidate,
            attempt=locked_attempt,
            event_type=evt_type,
            question_id=qv.id,
            client_event_id=f"{evt_base}-ans",
            client_timestamp=client_timestamp or now,
            payload={
                "previous_options": prev_keys,
                "selected_options": new_keys,
                "revision": next_rev,
            },
        )

    if is_flagged is not None and new_flagged != prev_flagged:
        flag_type = (
            AssessmentEvent.EventType.QUESTION_FLAGGED
            if new_flagged
            else AssessmentEvent.EventType.QUESTION_UNFLAGGED
        )
        record_telemetry_event(
            user=locked_attempt.candidate,
            attempt=locked_attempt,
            event_type=flag_type,
            question_id=qv.id,
            client_event_id=f"{evt_base}-flag",
            client_timestamp=client_timestamp or now,
            payload={"is_flagged": new_flagged, "revision": next_rev},
        )

    return (
        {
            "duplicate": False,
            "response_id": str(resp_obj.id),
            "question_version_id": str(qv.id),
            "selected_option_keys": resp_obj.selected_option_keys,
            "is_flagged": resp_obj.is_flagged,
            "revision": resp_obj.revision,
            "server_remaining_seconds": remaining_seconds(locked_attempt),
            "saved_at": resp_obj.updated_at.isoformat(),
        },
        200,
    )


def _trigger_post_finalization_processing(attempt: AssessmentAttempt) -> dict[str, Any]:
    """Trigger idempotent server-side scoring, derived features, and immediate report snapshot."""
    import logging

    logger = logging.getLogger(__name__)
    result: dict[str, Any] = {"scored": False, "report_created": False}
    try:
        from apps.scoring.models import ReportSnapshot
        from apps.scoring.services import (
            build_report_data_contract,
            compute_derived_features,
            score_attempt,
        )

        sc = score_attempt(attempt)
        compute_derived_features(attempt)
        result["scored"] = True
        result["scoring_calculation_id"] = str(sc.id)

        if attempt.assessment_version.report_release_mode == "IMMEDIATE":
            if not ReportSnapshot.objects.filter(attempt=attempt).exists():
                payload = build_report_data_contract(attempt)
                ReportSnapshot.objects.create(
                    attempt=attempt,
                    scoring_calculation=sc,
                    report_version=1,
                    payload_json=payload,
                )
            result["report_created"] = True
    except Exception:
        logger.exception("Post-finalization scoring/report processing failed for attempt=%s", attempt.id)
    return result


@transaction.atomic
def submit_attempt(attempt: AssessmentAttempt, actor=None) -> tuple[dict[str, Any], int]:
    """Idempotent transactional finalization of an AssessmentAttempt."""
    locked = AssessmentAttempt.objects.select_for_update().get(id=attempt.id)

    if enforce_deadline_if_expired(locked):
        proc = _trigger_post_finalization_processing(locked)
        return (
            {
                "attempt_id": str(locked.id),
                "status": locked.status,
                "submission_type": locked.submission_type,
                "timed_out_at": locked.timed_out_at.isoformat() if locked.timed_out_at else None,
                "already_finalized": False,
                "report_available": proc.get("report_created", False),
            },
            200,
        )

    if locked.status == AttemptStatus.SUBMITTED:
        return (
            {
                "attempt_id": str(locked.id),
                "status": locked.status,
                "submission_type": locked.submission_type,
                "submitted_at": locked.submitted_at.isoformat() if locked.submitted_at else None,
                "already_finalized": True,
            },
            200,
        )

    if locked.status != AttemptStatus.IN_PROGRESS:
        return (
            {
                "error": {
                    "code": "invalid_transition",
                    "message": f"Attempt in status {locked.status} cannot be submitted.",
                    "details": {},
                }
            },
            409,
        )

    now = timezone.now()
    locked.status = AttemptStatus.SUBMITTED
    locked.submitted_at = now
    locked.submission_type = SubmissionType.MANUAL
    locked.last_activity_at = now
    locked.save(
        update_fields=["status", "submitted_at", "submission_type", "last_activity_at", "updated_at"]
    )

    AttemptStateHistory.objects.create(
        attempt=locked,
        from_status=AttemptStatus.IN_PROGRESS,
        to_status=AttemptStatus.SUBMITTED,
        reason="Candidate submitted assessment.",
        actor=actor or locked.candidate,
    )
    record_telemetry_event(
        user=locked.candidate,
        attempt=locked,
        event_type=AssessmentEvent.EventType.ATTEMPT_SUBMITTED,
        client_event_id=f"srv-submit-{locked.id}",
        client_timestamp=now,
        payload={
            "answered_count": locked.responses.exclude(selected_option_keys=[]).count(),
            "flagged_count": locked.responses.filter(is_flagged=True).count(),
            "total_questions": locked.assessment_version.question_count,
        },
    )
    proc = _trigger_post_finalization_processing(locked)
    return (
        {
            "attempt_id": str(locked.id),
            "status": locked.status,
            "submission_type": locked.submission_type,
            "submitted_at": locked.submitted_at.isoformat(),
            "already_finalized": False,
            "scored": proc.get("scored", False),
            "report_available": proc.get("report_created", False),
        },
        200,
    )
