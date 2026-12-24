import io
import pytest
from django.core.exceptions import PermissionDenied
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.urls import reverse

from apps.assessments.models import Assessment, AssessmentVersion
from apps.audit.models import AuditLog
from apps.questions.models import Question, QuestionStatus, QuestionVersion
from apps.roles.constants import (
    ROLE_ADMINISTRATOR,
    ROLE_CANDIDATE,
    ROLE_CONTENT_EDITOR,
    ROLE_REVIEWER,
    ROLE_SUPPORT,
)
from apps.taxonomy.models import TagDimension, TagValue


@pytest.fixture
def seeded_taxonomy(db):
    call_command("seed_taxonomy")
    subject = TagDimension.objects.get(code="subject")
    difficulty = TagDimension.objects.get(code="difficulty")
    return {
        "subject_val": TagValue.objects.get(dimension=subject, code="anatomy"),
        "diff_val": TagValue.objects.get(dimension=difficulty, code="medium"),
    }


def _sample_question_payload(seeded_taxonomy, stem="Which joint is a hinge joint?"):
    return {
        "question_type": "MCQ_SINGLE",
        "stem": stem,
        "description": "Neutral sample question for testing.",
        "explanation": "The elbow acts primarily as a hinge joint.",
        "reference_source": "Standard Anatomy Text",
        "difficulty_label": "Medium",
        "options": [
            {"option_key": "A", "option_text": "Shoulder", "is_correct": False},
            {"option_key": "B", "option_text": "Elbow", "is_correct": True},
            {"option_key": "C", "option_text": "Hip", "is_correct": False},
            {"option_key": "D", "option_text": "Thumb CMC", "is_correct": False},
        ],
        "tag_value_ids": [
            str(seeded_taxonomy["subject_val"].id),
            str(seeded_taxonomy["diff_val"].id),
        ],
    }


@pytest.mark.django_db
class TestPhase2TaxonomyAndQuestions:
    def test_taxonomy_permissions_and_crud(self, make_user, auth_client, seeded_taxonomy):
        admin = make_user("adm-tax@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        editor = make_user("ed-tax@ptlens.test", role_code=ROLE_CONTENT_EDITOR)
        candidate = make_user("cand-tax@ptlens.test", role_code=ROLE_CANDIDATE)

        # Candidate blocked
        assert auth_client(candidate).get(reverse("taxonomy-dimensions-list")).status_code == 403
        # Editor can read but cannot create dimensions
        assert auth_client(editor).get(reverse("taxonomy-dimensions-list")).status_code == 200
        assert (
            auth_client(editor)
            .post(
                reverse("taxonomy-dimensions-list"),
                {"code": "custom-dim", "name": "Custom Dimension"},
                format="json",
            )
            .status_code
            == 403
        )
        # Admin can create dimension
        resp = auth_client(admin).post(
            reverse("taxonomy-dimensions-list"),
            {"code": "custom-dim", "name": "Custom Dimension", "selection_mode": "SINGLE"},
            format="json",
        )
        assert resp.status_code == 201
        assert TagDimension.objects.filter(code="custom-dim").exists()

    def test_question_workflow_and_immutable_versioning(
        self, make_user, auth_client, seeded_taxonomy
    ):
        admin = make_user("adm-q@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        editor = make_user("ed-q@ptlens.test", role_code=ROLE_CONTENT_EDITOR)
        reviewer = make_user("rev-q@ptlens.test", role_code=ROLE_REVIEWER)
        candidate = make_user("cand-q@ptlens.test", role_code=ROLE_CANDIDATE)

        # Candidate blocked from question bank & answer keys
        assert auth_client(candidate).get(reverse("questions-list-create")).status_code == 403

        # Editor creates draft v1
        create_resp = auth_client(editor).post(
            reverse("questions-list-create"),
            _sample_question_payload(seeded_taxonomy),
            format="json",
        )
        assert create_resp.status_code == 201
        q_id = create_resp.data["id"]
        v1_id = create_resp.data["current_version"]["id"]
        assert create_resp.data["status"] == QuestionStatus.DRAFT

        # Editor submits DRAFT -> REVIEW
        submit_resp = auth_client(editor).post(
            reverse("question-submit-review", args=[q_id]),
            {"comment": "Ready for review"},
            format="json",
        )
        assert submit_resp.status_code == 200
        assert submit_resp.data["status"] == QuestionStatus.REVIEW

        # Editor cannot approve own question
        assert (
            auth_client(editor)
            .post(reverse("question-approve", args=[q_id]), {}, format="json")
            .status_code
            == 403
        )

        # Reviewer rejects without comment -> 400
        assert (
            auth_client(reviewer)
            .post(reverse("question-reject", args=[q_id]), {"comment": ""}, format="json")
            .status_code
            == 400
        )

        # Reviewer rejects with comment -> DRAFT
        rej = auth_client(reviewer).post(
            reverse("question-reject", args=[q_id]),
            {"comment": "Clarify stem wording"},
            format="json",
        )
        assert rej.status_code == 200
        assert rej.data["status"] == QuestionStatus.DRAFT

        # Resubmit and approve
        assert (
            auth_client(editor)
            .post(reverse("question-submit-review", args=[q_id]), {}, format="json")
            .status_code
            == 200
        )
        approve = auth_client(reviewer).post(
            reverse("question-approve", args=[q_id]),
            {"comment": "Verified"},
            format="json",
        )
        assert approve.status_code == 200
        assert approve.data["status"] == QuestionStatus.APPROVED
        assert approve.data["current_version"]["is_locked"] is True

        # Direct DB mutation of locked version must fail
        v1 = QuestionVersion.objects.get(id=v1_id)
        v1.stem = "Tampered stem"
        with pytest.raises(PermissionDenied):
            v1.save()

        # Substantive edit via API forks v2 DRAFT while preserving v1 APPROVED unchanged
        edit_resp = auth_client(editor).patch(
            reverse("question-detail", args=[q_id]),
            {"stem": "Updated stem creating version 2?"},
            format="json",
        )
        assert edit_resp.status_code == 200
        assert edit_resp.data["latest_version_number"] == 2
        assert edit_resp.data["current_version"]["status"] == QuestionStatus.DRAFT
        assert edit_resp.data["published_version"]["id"] == v1_id
        v1.refresh_from_db()
        assert v1.stem == "Which joint is a hinge joint?"

        # Admin retires question
        retire = auth_client(admin).post(
            reverse("question-retire", args=[q_id]),
            {"comment": "End of cycle"},
            format="json",
        )
        assert retire.status_code == 200
        assert retire.data["status"] == QuestionStatus.RETIRED
        assert AuditLog.objects.filter(action="QUESTION_APPROVED", entity_id=str(q_id)).exists()

    def test_csv_import_validation_and_transaction_safety(self, make_user, auth_client):
        editor = make_user("ed-imp@ptlens.test", role_code=ROLE_CONTENT_EDITOR)
        client = auth_client(editor)

        bad_csv = (
            "stem,question_type,option_a,option_b,correct_option,difficulty_label\n"
            "Valid question row?,MCQ_SINGLE,Yes,No,A,Easy\n"
            ",MCQ_SINGLE,Yes,No,Z,Easy\n"
        ).encode("utf-8")
        bad_file = SimpleUploadedFile("bad.csv", bad_csv, content_type="text/csv")
        preview = client.post(reverse("questions-import-preview"), {"file": bad_file}, format="multipart")
        assert preview.status_code == 200
        assert preview.data["error_count"] == 1

        bad_file2 = SimpleUploadedFile("bad.csv", bad_csv, content_type="text/csv")
        commit_bad = client.post(reverse("questions-import-commit"), {"file": bad_file2}, format="multipart")
        assert commit_bad.status_code == 400
        assert Question.objects.count() == 0

        good_csv = (
            "stem,question_type,option_a,option_b,correct_option,difficulty_label\n"
            "Imported valid question one?,MCQ_SINGLE,Opt 1,Opt 2,A,Easy\n"
        ).encode("utf-8")
        good_file = SimpleUploadedFile("good.csv", good_csv, content_type="text/csv")
        commit_ok = client.post(reverse("questions-import-commit"), {"file": good_file}, format="multipart")
        assert commit_ok.status_code == 201
        assert commit_ok.data["imported_rows"] == 1
        assert Question.objects.count() == 1


@pytest.mark.django_db
class TestPhase2AssessmentsAndDashboard:
    def test_assessment_publish_immutability_and_dashboard_stats(
        self, make_user, auth_client, seeded_taxonomy
    ):
        admin = make_user("adm-asm@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        reviewer = make_user("rev-asm@ptlens.test", role_code=ROLE_REVIEWER)
        support = make_user("sup-asm@ptlens.test", role_code=ROLE_SUPPORT)
        make_user("cand-asm@ptlens.test", role_code=ROLE_CANDIDATE)

        # Support blocked from admin dashboard stats & assessments
        assert auth_client(support).get(reverse("assessments-list-create")).status_code == 403

        # Create & approve a question
        q_resp = auth_client(admin).post(
            reverse("questions-list-create"),
            _sample_question_payload(seeded_taxonomy, stem="Approved assessment item?"),
            format="json",
        )
        q_id = q_resp.data["id"]
        draft_qv_id = q_resp.data["current_version"]["id"]

        # Unapproved question cannot be added to assessment
        bad_asm = auth_client(admin).post(
            reverse("assessments-list-create"),
            {"title": "Bad Assessment", "question_version_ids": [draft_qv_id]},
            format="json",
        )
        assert bad_asm.status_code == 400

        auth_client(admin).post(reverse("question-submit-review", args=[q_id]), {}, format="json")
        auth_client(reviewer).post(reverse("question-approve", args=[q_id]), {}, format="json")

        # Create & publish assessment with approved question version
        asm_resp = auth_client(admin).post(
            reverse("assessments-list-create"),
            {
                "title": "Pilot Diagnostic Assessment",
                "duration_minutes": 45,
                "permitted_attempts": 1,
                "randomize_questions": True,
                "randomize_options": True,
                "question_version_ids": [draft_qv_id],
            },
            format="json",
        )
        assert asm_resp.status_code == 201
        asm_id = asm_resp.data["id"]
        v1_id = asm_resp.data["current_version"]["id"]

        pub_resp = auth_client(admin).post(reverse("assessment-publish", args=[asm_id]), {}, format="json")
        assert pub_resp.status_code == 200
        assert pub_resp.data["status"] == "PUBLISHED"
        assert pub_resp.data["published_version"]["is_locked"] is True

        # Direct mutation of locked assessment version must fail
        av1 = AssessmentVersion.objects.get(id=v1_id)
        av1.title = "Mutated"
        with pytest.raises(PermissionDenied):
            av1.save()

        # Editing published assessment forks v2 DRAFT preserving v1 PUBLISHED
        edit_asm = auth_client(admin).patch(
            reverse("assessment-detail", args=[asm_id]),
            {"title": "Pilot Diagnostic Assessment v2"},
            format="json",
        )
        assert edit_asm.status_code == 200
        assert edit_asm.data["latest_version_number"] == 2
        assert edit_asm.data["published_version"]["id"] == v1_id

        # Real DB dashboard stats
        stats = auth_client(admin).get(reverse("admin-dashboard-stats"))
        assert stats.status_code == 200
        assert stats.data["total_candidates"] >= 1
        assert stats.data["questions"]["approved"] == 1
        assert stats.data["assessments"]["total"] == 1
