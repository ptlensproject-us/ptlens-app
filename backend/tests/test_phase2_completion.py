import pytest
from django.core.management import call_command

from apps.accounts.models import UserConsent
from apps.assessments.models import Assessment, AssessmentItem, AssessmentStatus, AssessmentVersion
from apps.audit.models import AuditLog
from apps.questions.models import Question, QuestionOption, QuestionStatus, QuestionVersion
from apps.roles.constants import (
    ROLE_ADMINISTRATOR,
    ROLE_CANDIDATE,
    ROLE_CONTENT_EDITOR,
    ROLE_SUPPORT,
)
from apps.taxonomy.models import QuestionTagMapping, TagDimension, TagValue


@pytest.mark.django_db
class TestPhase2CompletionEndpoints:
    def test_candidate_management_crud_suspend_activate_and_rbac(self, make_user, auth_client):
        admin = make_user("adm-cm@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        support = make_user("sup-cm@ptlens.test", role_code=ROLE_SUPPORT)
        editor = make_user("ed-cm@ptlens.test", role_code=ROLE_CONTENT_EDITOR)
        cand = make_user("cand-cm@ptlens.test", role_code=ROLE_CANDIDATE)
        UserConsent.objects.create(
            user=cand,
            consent_type=UserConsent.ConsentType.TERMS_OF_SERVICE,
            version="2026-12-v1",
        )

        # Editor and Candidate blocked
        assert auth_client(editor).get("/api/v1/admin/candidates/").status_code == 403
        assert auth_client(cand).get("/api/v1/admin/candidates/").status_code == 403

        # Support can list & view detail, cannot suspend
        sup_client = auth_client(support)
        list_resp = sup_client.get("/api/v1/admin/candidates/?search=cand-cm")
        assert list_resp.status_code == 200
        assert list_resp.data["count"] == 1
        assert list_resp.data["results"][0]["consent_count"] == 1

        detail_resp = sup_client.get(f"/api/v1/admin/candidates/{cand.id}/")
        assert detail_resp.status_code == 200
        assert len(detail_resp.data["consents"]) == 1

        assert (
            sup_client.post(
                f"/api/v1/admin/candidates/{cand.id}/suspend/", {"reason": "Attempted by support"}
            ).status_code
            == 403
        )

        # Admin cannot self-suspend
        adm_client = auth_client(admin)
        assert (
            adm_client.post(
                f"/api/v1/admin/candidates/{admin.id}/suspend/", {"reason": "Self lock test"}
            ).status_code
            == 400
        )

        # Admin suspends & reactivates with audit trail
        susp = adm_client.post(
            f"/api/v1/admin/candidates/{cand.id}/suspend/", {"reason": "Policy review hold"}
        )
        assert susp.status_code == 200
        assert susp.data["is_suspended"] is True
        assert AuditLog.objects.filter(
            action="ACCOUNT_SUSPENDED", entity_id=str(cand.id)
        ).exists()

        # Filter suspended works
        filt = adm_client.get("/api/v1/admin/candidates/?status=suspended")
        assert filt.status_code == 200
        assert filt.data["count"] == 1

        act = adm_client.post(f"/api/v1/admin/candidates/{cand.id}/activate/", {})
        assert act.status_code == 200
        assert act.data["is_suspended"] is False
        assert AuditLog.objects.filter(
            action="ACCOUNT_ACTIVATED", entity_id=str(cand.id)
        ).exists()

    def test_question_duplicate_creates_independent_draft(self, make_user, auth_client):
        call_command("seed_taxonomy")
        editor = make_user("ed-dup@ptlens.test", role_code=ROLE_CONTENT_EDITOR)
        dim = TagDimension.objects.get(code="subject")
        tv = TagValue.objects.get(dimension=dim, code="anatomy")

        src = Question.objects.create(
            question_code="Q-DUP01", status=QuestionStatus.APPROVED, created_by=editor
        )
        src_ver = QuestionVersion.objects.create(
            question=src,
            version_number=1,
            stem="Original anatomical stem?",
            explanation="Original rationale",
            status=QuestionStatus.APPROVED,
            is_locked=True,
            created_by=editor,
        )
        QuestionOption.objects.create(
            question_version=src_ver, option_key="A", option_text="Choice A", is_correct=True
        )
        QuestionOption.objects.create(
            question_version=src_ver, option_key="B", option_text="Choice B", is_correct=False
        )
        QuestionTagMapping.objects.create(question_version=src_ver, tag_value=tv)
        src.current_version = src_ver
        src.save(update_fields=["current_version"])

        resp = auth_client(editor).post(f"/api/v1/questions/{src.id}/duplicate/", {})
        assert resp.status_code == 201
        assert resp.data["question_code"] != src.question_code
        assert resp.data["status"] == QuestionStatus.DRAFT
        assert resp.data["current_version"]["stem"] == "Original anatomical stem?"
        assert len(resp.data["current_version"]["options"]) == 2
        assert len(resp.data["current_version"]["tags"]) == 1
        assert AuditLog.objects.filter(action="QUESTION_DUPLICATED").exists()

    def test_assessment_preview_hides_answer_keys_and_reports_warnings(self, make_user, auth_client):
        admin = make_user("adm-prev@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        q = Question.objects.create(
            question_code="Q-PRV01", status=QuestionStatus.APPROVED, created_by=admin
        )
        qv = QuestionVersion.objects.create(
            question=q,
            version_number=1,
            stem="Preview stem?",
            status=QuestionStatus.APPROVED,
            is_locked=True,
            created_by=admin,
        )
        QuestionOption.objects.create(
            question_version=qv, option_key="A", option_text="Alpha", is_correct=True
        )
        QuestionOption.objects.create(
            question_version=qv, option_key="B", option_text="Beta", is_correct=False
        )
        q.current_version = qv
        q.save(update_fields=["current_version"])

        asm = Assessment.objects.create(
            code="ASM-PRV01", title="Preview Exam", status=AssessmentStatus.DRAFT, created_by=admin
        )
        ver = AssessmentVersion.objects.create(
            assessment=asm,
            version_number=1,
            title="Preview Exam",
            question_count=1,
            duration_minutes=30,
            status=AssessmentStatus.DRAFT,
        )
        AssessmentItem.objects.create(
            assessment_version=ver, question=q, question_version=qv, display_order=1
        )
        asm.current_version = ver
        asm.save(update_fields=["current_version"])

        resp = auth_client(admin).get(f"/api/v1/assessments/{asm.id}/preview/")
        assert resp.status_code == 200
        assert resp.data["ready_to_publish"] is True
        assert resp.data["warnings"] == []
        opt = resp.data["items"][0]["options"][0]
        assert "is_correct" not in opt
