import uuid
from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.core.exceptions import PermissionDenied
from django.core.management import call_command
from django.db import IntegrityError
from django.utils import timezone

from apps.assessment_events.models import AssessmentEvent
from apps.assessments.models import Assessment, AssessmentStatus
from apps.commerce.models import Entitlement, EntitlementStatus
from apps.questions.models import Question, QuestionStatus
from apps.roles.constants import ROLE_CANDIDATE
from apps.taxonomy.models import TagDimension

User = get_user_model()


@pytest.mark.django_db
class TestDemoAssessmentFoundation:
    def setup_method(self):
        call_command("seed_demo_data", allow_non_debug=True)

    def test_taxonomy_has_all_six_dimensions(self):
        required_codes = {
            "subject",
            "topic",
            "difficulty",
            "knowledge-area",
            "skill",
            "question-type",
        }
        existing = set(TagDimension.objects.filter(code__in=required_codes).values_list("code", flat=True))
        assert existing == required_codes

    def test_45_approved_demo_questions_with_metadata_and_idempotency(self):
        qs = Question.objects.filter(question_code__startswith="PTL-DEMO-").select_related("published_version")
        assert qs.count() == 45

        for q in qs:
            assert q.status == QuestionStatus.APPROVED
            pv = q.published_version
            assert pv is not None
            assert pv.is_locked is True
            assert pv.options.count() == 4
            assert pv.options.filter(is_correct=True).count() == 1
            assert pv.tag_mappings.count() == 6

        # Re-running seeder must not duplicate records
        call_command("seed_demo_data", allow_non_debug=True)
        assert Question.objects.filter(question_code__startswith="PTL-DEMO-").count() == 45

    def test_5_demo_candidates_with_entitlements(self):
        emails = [f"demo.candidate0{i}@example.com" for i in range(1, 6)]
        candidates = User.objects.filter(email__in=emails)
        assert candidates.count() == 5
        for c in candidates:
            assert ROLE_CANDIDATE in c.role_codes
            assert Entitlement.objects.filter(candidate=c, status=EntitlementStatus.ACTIVE).count() == 3

    def test_3_published_assessments_and_exact_difficulty_distributions(self):
        expected = {
            "PTL-ASM-FOUNDATIONS": (20, {"Easy": 5, "Medium": 7, "Hard": 3}),
            "PTL-ASM-REASONING": (25, {"Easy": 4, "Medium": 7, "Hard": 4}),
            "PTL-ASM-SCENARIOS": (30, {"Easy": 3, "Medium": 7, "Hard": 5}),
        }
        for code, (duration, dist) in expected.items():
            asm = Assessment.objects.select_related("published_version").get(code=code)
            assert asm.status == AssessmentStatus.PUBLISHED
            pv = asm.published_version
            assert pv is not None
            assert pv.is_locked is True
            assert pv.duration_minutes == duration
            assert pv.question_count == 15
            assert pv.items.count() == 15

            actual_dist = {"Easy": 0, "Medium": 0, "Hard": 0}
            for item in pv.items.select_related("question_version"):
                assert item.question_version.status == QuestionStatus.APPROVED
                assert item.question_version.is_locked is True
                actual_dist[item.question_version.difficulty_label] += 1
            assert actual_dist == dist

            # Locked assessment version must be immutable
            pv.duration_minutes = 99
            with pytest.raises(PermissionDenied):
                pv.save()

    def test_seven_scripted_synthetic_telemetry_scenarios(self):
        """Verify all 7 PRD behaviour scenarios against append-only AssessmentEvent engine."""
        cand = User.objects.get(email="demo.candidate01@example.com")
        now = timezone.now()

        def emit(attempt_id, seq, etype, qid=None, payload=None, cid=None, offset_s=0):
            return AssessmentEvent.objects.create(
                user=cand,
                attempt_id=attempt_id,
                event_type=etype,
                question_id=qid,
                payload=payload or {},
                client_event_id=cid or f"{attempt_id}-{seq}",
                client_timestamp=now + timedelta(seconds=offset_s),
                sequence_number=seq,
            )

        q1, q2, q3, q4 = list(
            Question.objects.filter(question_code__startswith="PTL-DEMO-")
            .order_by("question_code")
            .values_list("id", flat=True)[:4]
        )

        # Scenario 1: Normal Candidate
        a1 = uuid.uuid4()
        emit(a1, 1, AssessmentEvent.EventType.ATTEMPT_STARTED, offset_s=0)
        emit(a1, 2, AssessmentEvent.EventType.QUESTION_VIEWED, qid=q1, offset_s=2)
        emit(a1, 3, AssessmentEvent.EventType.ANSWER_SELECTED, qid=q1, payload={"selected": "B"}, offset_s=8)
        emit(a1, 4, AssessmentEvent.EventType.AUTOSAVE_CONFIRMED, qid=q1, offset_s=9)
        emit(a1, 5, AssessmentEvent.EventType.ATTEMPT_SUBMITTED, offset_s=30)
        assert AssessmentEvent.objects.filter(attempt_id=a1).count() == 5

        # Scenario 2: Frequent Answer Changes (A -> B -> D preserved)
        a2 = uuid.uuid4()
        emit(a2, 1, AssessmentEvent.EventType.ANSWER_SELECTED, qid=q1, payload={"selected": "A"}, offset_s=1)
        emit(a2, 2, AssessmentEvent.EventType.ANSWER_CHANGED, qid=q1, payload={"from": "A", "to": "B"}, offset_s=4)
        emit(a2, 3, AssessmentEvent.EventType.ANSWER_CHANGED, qid=q1, payload={"from": "B", "to": "D"}, offset_s=9)
        assert AssessmentEvent.objects.filter(attempt_id=a2, question_id=q1).count() == 3

        # Scenario 3: Question Revisit
        a3 = uuid.uuid4()
        emit(a3, 1, AssessmentEvent.EventType.QUESTION_VIEWED, qid=q1)
        emit(a3, 2, AssessmentEvent.EventType.QUESTION_NAVIGATED, qid=q2)
        emit(a3, 3, AssessmentEvent.EventType.QUESTION_NAVIGATED, qid=q3)
        emit(a3, 4, AssessmentEvent.EventType.QUESTION_REVISITED, qid=q1)
        emit(a3, 5, AssessmentEvent.EventType.ANSWER_CHANGED, qid=q1, payload={"from": "A", "to": "C"})
        assert AssessmentEvent.objects.filter(attempt_id=a3, event_type=AssessmentEvent.EventType.QUESTION_REVISITED).exists()

        # Scenario 4: Flagging & Unflagging
        a4 = uuid.uuid4()
        emit(a4, 1, AssessmentEvent.EventType.QUESTION_FLAGGED, qid=q4)
        emit(a4, 2, AssessmentEvent.EventType.QUESTION_NAVIGATED, qid=q2)
        emit(a4, 3, AssessmentEvent.EventType.QUESTION_REVISITED, qid=q4)
        emit(a4, 4, AssessmentEvent.EventType.QUESTION_UNFLAGGED, qid=q4)
        assert AssessmentEvent.objects.filter(attempt_id=a4, event_type=AssessmentEvent.EventType.QUESTION_FLAGGED).count() == 1
        assert AssessmentEvent.objects.filter(attempt_id=a4, event_type=AssessmentEvent.EventType.QUESTION_UNFLAGGED).count() == 1

        # Scenario 5: Network Interruption & Recovery + Idempotency
        a5 = uuid.uuid4()
        emit(a5, 1, AssessmentEvent.EventType.SESSION_INTERRUPTED, cid="net-1")
        emit(a5, 2, AssessmentEvent.EventType.AUTOSAVE_FAILED, qid=q1, cid="net-2")
        emit(a5, 3, AssessmentEvent.EventType.SESSION_RECONNECTED, cid="net-3")
        emit(a5, 4, AssessmentEvent.EventType.SYNC_STARTED, cid="net-4")
        emit(a5, 5, AssessmentEvent.EventType.SYNC_COMPLETED, cid="net-5")
        from django.db import transaction

        with pytest.raises(IntegrityError):
            with transaction.atomic():
                emit(a5, 5, AssessmentEvent.EventType.SYNC_COMPLETED, cid="net-5")

        # Scenario 6: Timeout
        a6 = uuid.uuid4()
        ev_to = emit(a6, 1, AssessmentEvent.EventType.ATTEMPT_TIMED_OUT)
        with pytest.raises(PermissionDenied):
            ev_to.delete()

        # Scenario 7: Unanswered Questions preserved on submit
        a7 = uuid.uuid4()
        emit(a7, 1, AssessmentEvent.EventType.QUESTION_VIEWED, qid=q1)
        emit(a7, 2, AssessmentEvent.EventType.QUESTION_VIEWED, qid=q2)
        emit(a7, 3, AssessmentEvent.EventType.ATTEMPT_SUBMITTED, payload={"unanswered_count": 2})
        assert AssessmentEvent.objects.filter(attempt_id=a7, event_type=AssessmentEvent.EventType.ANSWER_SELECTED).count() == 0
