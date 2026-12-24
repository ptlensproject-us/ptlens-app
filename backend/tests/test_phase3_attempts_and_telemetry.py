import uuid
from datetime import timedelta

import pytest
from django.utils import timezone

from apps.assessment_events.models import AssessmentEvent
from apps.assessments.models import Assessment, AssessmentItem, AssessmentStatus, AssessmentVersion
from apps.attempts.models import (
    AssessmentAttempt,
    AttemptResponse,
    AttemptResponseRevision,
    AttemptStatus,
)
from apps.questions.models import Question, QuestionOption, QuestionStatus, QuestionVersion
from apps.roles.constants import ROLE_ADMINISTRATOR, ROLE_CANDIDATE, ROLE_SUPPORT


def _create_published_assessment(admin, duration_minutes=30, permitted_attempts=2):
    q = Question.objects.create(
        question_code=f"Q-P3-{uuid.uuid4().hex[:5].upper()}",
        status=QuestionStatus.APPROVED,
        created_by=admin,
    )
    qv = QuestionVersion.objects.create(
        question=q,
        version_number=1,
        stem="Which nerve innervates the deltoid muscle?",
        explanation="Axillary nerve innervates the deltoid.",
        status=QuestionStatus.APPROVED,
        is_locked=True,
        created_by=admin,
    )
    for key, text, is_correct in [
        ("A", "Radial nerve", False),
        ("B", "Ulnar nerve", False),
        ("C", "Axillary nerve", True),
        ("D", "Median nerve", False),
    ]:
        QuestionOption.objects.create(
            question_version=qv, option_key=key, option_text=text, is_correct=is_correct
        )
    q.current_version = qv
    q.published_version = qv
    q.save(update_fields=["current_version", "published_version"])

    asm = Assessment.objects.create(
        code=f"ASM-P3-{uuid.uuid4().hex[:5].upper()}",
        title="Neuroanatomy Practice",
        description="Published assessment for Phase 3 testing.",
        instructions="Select the single best answer.",
        status=AssessmentStatus.PUBLISHED,
        created_by=admin,
    )
    ver = AssessmentVersion.objects.create(
        assessment=asm,
        version_number=1,
        title=asm.title,
        description=asm.description,
        instructions=asm.instructions,
        question_count=1,
        duration_minutes=duration_minutes,
        permitted_attempts=permitted_attempts,
        status=AssessmentStatus.PUBLISHED,
        is_locked=True,
        published_at=timezone.now(),
        published_by=admin,
    )
    AssessmentItem.objects.create(
        assessment_version=ver, question=q, question_version=qv, display_order=1
    )
    asm.current_version = ver
    asm.published_version = ver
    asm.save(update_fields=["current_version", "published_version"])
    return asm, ver, qv


@pytest.mark.django_db
class TestPhase3AttemptsAndTelemetry:
    def test_scenario_a_normal_lifecycle_and_no_answer_key_leak(self, make_user, auth_client):
        admin = make_user("adm-p3a@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        cand = make_user("cand-p3a@ptlens.test", role_code=ROLE_CANDIDATE)
        asm, ver, qv = _create_published_assessment(admin)

        client = auth_client(cand)
        dash = client.get("/api/v1/candidate/dashboard/")
        assert dash.status_code == 200
        assert dash.data["summary"]["available_assessments"] == 1

        instr = client.get(f"/api/v1/candidate/assessments/{asm.id}/instructions/")
        assert instr.status_code == 200
        assert instr.data["question_count"] == 1

        start = client.post("/api/v1/attempts/start/", {"assessment_id": str(asm.id), "session_id": "tab-1"})
        assert start.status_code == 201
        attempt_id = start.data["attempt_id"]
        assert start.data["created"] is True

        qs_resp = client.get(f"/api/v1/attempts/{attempt_id}/questions/")
        assert qs_resp.status_code == 200
        for opt in qs_resp.data["questions"][0]["options"]:
            assert "is_correct" not in opt

        save = client.post(
            f"/api/v1/attempts/{attempt_id}/responses/",
            {
                "question_version_id": str(qv.id),
                "selected_option_keys": ["C"],
                "is_flagged": True,
                "expected_revision": 0,
                "client_event_id": "evt-a-1",
            },
        )
        assert save.status_code == 200
        assert save.data["revision"] == 1
        assert save.data["is_flagged"] is True

        sub = client.post(f"/api/v1/attempts/{attempt_id}/submit/", {})
        assert sub.status_code == 200
        assert sub.data["status"] == AttemptStatus.SUBMITTED
        assert sub.data["already_finalized"] is False

        # Idempotent repeat submit
        sub2 = client.post(f"/api/v1/attempts/{attempt_id}/submit/", {})
        assert sub2.status_code == 200
        assert sub2.data["already_finalized"] is True

        # Post-submission modification rejected
        late = client.post(
            f"/api/v1/attempts/{attempt_id}/responses/",
            {
                "question_version_id": str(qv.id),
                "selected_option_keys": ["A"],
                "client_event_id": "evt-a-late",
            },
        )
        assert late.status_code == 409

    def test_scenario_b_answer_changes_preserve_full_history(self, make_user, auth_client):
        admin = make_user("adm-p3b@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        cand = make_user("cand-p3b@ptlens.test", role_code=ROLE_CANDIDATE)
        asm, _, qv = _create_published_assessment(admin)
        client = auth_client(cand)

        attempt_id = client.post("/api/v1/attempts/start/", {"assessment_id": str(asm.id)}).data["attempt_id"]

        for idx, opt in enumerate(["B", "D", "C"]):
            resp = client.post(
                f"/api/v1/attempts/{attempt_id}/responses/",
                {
                    "question_version_id": str(qv.id),
                    "selected_option_keys": [opt],
                    "expected_revision": idx,
                    "client_event_id": f"evt-b-{opt}",
                },
            )
            assert resp.status_code == 200

        current = AttemptResponse.objects.get(attempt_id=attempt_id, question_version=qv)
        assert current.selected_option_keys == ["C"]
        assert current.revision == 3

        revs = list(
            AttemptResponseRevision.objects.filter(attempt_id=attempt_id).order_by("revision_number")
        )
        assert len(revs) == 3
        assert [r.new_option_keys for r in revs] == [["B"], ["D"], ["C"]]

        evts = list(
            AssessmentEvent.objects.filter(
                attempt_id=attempt_id,
                event_type__in=["ANSWER_SELECTED", "ANSWER_CHANGED"],
            ).order_by("sequence_number")
        )
        assert [e.event_type for e in evts] == ["ANSWER_SELECTED", "ANSWER_CHANGED", "ANSWER_CHANGED"]

    def test_scenario_c_resume_does_not_duplicate_attempt(self, make_user, auth_client):
        admin = make_user("adm-p3c@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        cand = make_user("cand-p3c@ptlens.test", role_code=ROLE_CANDIDATE)
        asm, _, _ = _create_published_assessment(admin, permitted_attempts=2)
        client = auth_client(cand)

        s1 = client.post("/api/v1/attempts/start/", {"assessment_id": str(asm.id)})
        s2 = client.post("/api/v1/attempts/start/", {"assessment_id": str(asm.id)})
        assert s1.status_code == 201
        assert s2.status_code == 200
        assert s1.data["attempt_id"] == s2.data["attempt_id"]
        assert s2.data["resumed"] is True
        assert AssessmentAttempt.objects.filter(candidate=cand).count() == 1

    def test_scenario_d_idempotent_events_and_offline_sync(self, make_user, auth_client):
        admin = make_user("adm-p3d@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        cand = make_user("cand-p3d@ptlens.test", role_code=ROLE_CANDIDATE)
        asm, _, qv = _create_published_assessment(admin)
        client = auth_client(cand)

        attempt_id = client.post("/api/v1/attempts/start/", {"assessment_id": str(asm.id)}).data["attempt_id"]
        now_iso = timezone.now().isoformat()

        batch = {
            "events": [
                {"event_type": "QUESTION_VIEWED", "client_event_id": "dup-1", "question_id": str(qv.id), "client_timestamp": now_iso},
                {"event_type": "QUESTION_VIEWED", "client_event_id": "dup-1", "question_id": str(qv.id), "client_timestamp": now_iso},
            ]
        }
        r = client.post(f"/api/v1/attempts/{attempt_id}/events/", batch, format="json")
        assert r.status_code == 200
        assert r.data["created"] == 1
        assert r.data["duplicates"] == 1

        sync = client.post(
            f"/api/v1/attempts/{attempt_id}/sync/",
            {
                "responses": [
                    {
                        "question_version_id": str(qv.id),
                        "selected_option_keys": ["C"],
                        "expected_revision": 0,
                        "client_event_id": "sync-resp-1",
                    }
                ],
                "events": [
                    {"event_type": "SESSION_RECONNECTED", "client_event_id": "sync-evt-1", "client_timestamp": now_iso}
                ],
            },
            format="json",
        )
        assert sync.status_code == 200
        assert sync.data["responses_synced"] == 1
        assert sync.data["events_created"] == 1

    def test_scenario_e_timeout_enforced_server_side(self, make_user, auth_client):
        admin = make_user("adm-p3e@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        cand = make_user("cand-p3e@ptlens.test", role_code=ROLE_CANDIDATE)
        asm, _, qv = _create_published_assessment(admin, duration_minutes=10)
        client = auth_client(cand)

        attempt_id = client.post("/api/v1/attempts/start/", {"assessment_id": str(asm.id)}).data["attempt_id"]
        AssessmentAttempt.objects.filter(id=attempt_id).update(
            deadline_at=timezone.now() - timedelta(seconds=5)
        )

        save = client.post(
            f"/api/v1/attempts/{attempt_id}/responses/",
            {"question_version_id": str(qv.id), "selected_option_keys": ["A"], "client_event_id": "late-1"},
        )
        assert save.status_code == 409
        att = AssessmentAttempt.objects.get(id=attempt_id)
        assert att.status == AttemptStatus.TIMED_OUT

    def test_scenario_f_stale_tab_conflict_detected(self, make_user, auth_client):
        admin = make_user("adm-p3f@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        cand = make_user("cand-p3f@ptlens.test", role_code=ROLE_CANDIDATE)
        asm, _, qv = _create_published_assessment(admin)
        client = auth_client(cand)

        attempt_id = client.post("/api/v1/attempts/start/", {"assessment_id": str(asm.id)}).data["attempt_id"]
        first = client.post(
            f"/api/v1/attempts/{attempt_id}/responses/",
            {"question_version_id": str(qv.id), "selected_option_keys": ["B"], "expected_revision": 0, "client_event_id": "tab1-1"},
        )
        assert first.status_code == 200

        stale = client.post(
            f"/api/v1/attempts/{attempt_id}/responses/",
            {"question_version_id": str(qv.id), "selected_option_keys": ["A"], "expected_revision": 0, "client_event_id": "tab2-1"},
        )
        assert stale.status_code == 409
        assert stale.data["error"]["code"] == "revision_conflict"
        assert AttemptResponse.objects.get(attempt_id=attempt_id).selected_option_keys == ["B"]

    def test_scenario_g_security_idor_and_support_diagnostics(self, make_user, auth_client):
        admin = make_user("adm-p3g@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        support = make_user("sup-p3g@ptlens.test", role_code=ROLE_SUPPORT)
        cand_a = make_user("canda-p3g@ptlens.test", role_code=ROLE_CANDIDATE)
        cand_b = make_user("candb-p3g@ptlens.test", role_code=ROLE_CANDIDATE)
        asm, _, qv = _create_published_assessment(admin)

        attempt_id = auth_client(cand_a).post("/api/v1/attempts/start/", {"assessment_id": str(asm.id)}).data["attempt_id"]

        # Candidate B cannot read or mutate Candidate A's attempt
        client_b = auth_client(cand_b)
        assert client_b.get(f"/api/v1/attempts/{attempt_id}/").status_code == 404
        assert client_b.get(f"/api/v1/attempts/{attempt_id}/questions/").status_code == 404
        assert client_b.post(f"/api/v1/attempts/{attempt_id}/submit/", {}).status_code == 404

        # Invalid option rejected
        bad_opt = auth_client(cand_a).post(
            f"/api/v1/attempts/{attempt_id}/responses/",
            {"question_version_id": str(qv.id), "selected_option_keys": ["Z"], "client_event_id": "bad-opt"},
        )
        assert bad_opt.status_code == 400

        # Candidate blocked from admin diagnostics; Support allowed
        assert auth_client(cand_a).get(f"/api/v1/admin/attempts/{attempt_id}/diagnostics/").status_code == 403
        diag = auth_client(support).get(f"/api/v1/admin/attempts/{attempt_id}/diagnostics/")
        assert diag.status_code == 200
        assert diag.data["candidate_email"] == cand_a.email
