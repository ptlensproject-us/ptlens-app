import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from rest_framework.test import APIClient

from apps.accounts.models import UserProfile
from apps.questions.models import Question, QuestionReviewComment, QuestionStatus, QuestionVersion
from apps.roles.constants import (
    ROLE_ADMINISTRATOR,
    ROLE_CANDIDATE,
    ROLE_CONTENT_EDITOR,
    ROLE_REVIEWER,
    ROLE_SUPPORT,
)
from apps.roles.models import Role, UserRole

User = get_user_model()


def _mk_user(email: str, role_code: str, active: bool = True, suspended: bool = False):
    u = User.objects.create_user(
        email=email,
        password="StrongPassword!123",
        is_active=active,
        is_suspended=suspended,
        is_email_verified=True,
    )
    UserProfile.objects.create(user=u, first_name=role_code.title(), last_name="User", display_name=role_code)
    role = Role.objects.get(code=role_code)
    UserRole.objects.create(user=u, role=role)
    return u


def _client(user) -> APIClient:
    c = APIClient()
    c.force_authenticate(user=user)
    return c


@pytest.mark.django_db
class TestContentEditorDashboardAndRBAC:
    def setup_method(self):
        call_command("seed_roles")
        self.admin = _mk_user("admin.ce@ptlens.test", ROLE_ADMINISTRATOR)
        self.editor = _mk_user("editor.ce@ptlens.test", ROLE_CONTENT_EDITOR)
        self.reviewer = _mk_user("reviewer.ce@ptlens.test", ROLE_REVIEWER)
        self.support = _mk_user("support.ce@ptlens.test", ROLE_SUPPORT)
        self.candidate = _mk_user("cand.ce@ptlens.test", ROLE_CANDIDATE)

    def test_editor_dashboard_returns_real_counts_work_queue_and_activity(self):
        editor_client = _client(self.editor)

        # Create a draft question via the real API
        create_resp = editor_client.post(
            "/api/v1/questions/",
            {
                "question_type": "MCQ_SINGLE",
                "stem": "Which artery supplies the anterior compartment of the thigh?",
                "difficulty_label": "Medium",
                "explanation": "Femoral artery supplies the anterior thigh.",
                "options": [
                    {"option_key": "A", "option_text": "Femoral artery", "is_correct": True},
                    {"option_key": "B", "option_text": "Popliteal artery", "is_correct": False},
                    {"option_key": "C", "option_text": "Sciatic artery", "is_correct": False},
                    {"option_key": "D", "option_text": "Radial artery", "is_correct": False},
                ],
                "tag_value_ids": [],
            },
            format="json",
        )
        assert create_resp.status_code == 201, create_resp.data
        qid = create_resp.data["id"]

        # Simulate a returned revision comment on a draft question
        q = Question.objects.get(id=qid)
        QuestionReviewComment.objects.create(
            question=q,
            question_version=q.current_version,
            author=self.reviewer,
            action="REJECTED",
            comment="Please clarify clinical stem phrasing.",
        )

        # Create an approved question directly for count verification
        q2 = Question.objects.create(
            question_code="Q-CE-APPROVED",
            question_type="MCQ_SINGLE",
            status=QuestionStatus.APPROVED,
            latest_version_number=1,
            created_by=self.editor,
            updated_by=self.editor,
        )
        v2 = QuestionVersion.objects.create(
            question=q2,
            version_number=1,
            stem="Approved item stem",
            status=QuestionStatus.APPROVED,
            is_locked=True,
            created_by=self.editor,
        )
        q2.current_version = v2
        q2.published_version = v2
        q2.save(update_fields=["current_version", "published_version"])

        resp = editor_client.get("/api/v1/questions/editor-dashboard/")
        assert resp.status_code == 200, resp.data
        counts = resp.data["counts"]
        assert counts["total_questions"] == 2
        assert counts["draft_questions"] == 1
        assert counts["approved_questions"] == 1
        assert counts["returned_for_revision"] == 1
        assert len(resp.data["recent_questions"]) == 2
        assert any(item["type"] == "RETURNED" for item in resp.data["work_queue"])
        assert any(act["action"] == "QUESTION_CREATED" for act in resp.data["recent_activity"])

    def test_content_editor_rbac_boundaries(self):
        editor_client = _client(self.editor)

        # Allowed editorial endpoints
        assert editor_client.get("/api/v1/questions/").status_code == 200
        assert editor_client.get("/api/v1/questions/editor-dashboard/").status_code == 200
        assert editor_client.get("/api/v1/taxonomy/dimensions/").status_code == 200
        assert editor_client.get("/api/v1/questions/export/").status_code == 200

        # Blocked admin endpoints
        assert editor_client.get("/api/v1/admin/staff/").status_code == 403
        assert editor_client.post("/api/v1/admin/staff/", {}, format="json").status_code == 403
        assert editor_client.get("/api/v1/admin/roles/").status_code == 403
        assert editor_client.get("/api/v1/admin/config/").status_code == 403

        # Blocked reviewer-only approve/reject actions
        q = Question.objects.create(
            question_code="Q-CE-LOCKED",
            question_type="MCQ_SINGLE",
            status=QuestionStatus.REVIEW,
            latest_version_number=1,
            created_by=self.editor,
        )
        v = QuestionVersion.objects.create(
            question=q,
            version_number=1,
            stem="In review stem",
            status=QuestionStatus.REVIEW,
            created_by=self.editor,
        )
        q.current_version = v
        q.save(update_fields=["current_version"])
        assert editor_client.post(f"/api/v1/questions/{q.id}/approve/", {}).status_code == 403
        assert editor_client.post(f"/api/v1/questions/{q.id}/reject/", {"comment": "No"}).status_code == 403

    def test_candidate_and_support_and_inactive_blocked_from_editor_dashboard(self):
        assert _client(self.candidate).get("/api/v1/questions/editor-dashboard/").status_code == 403
        assert _client(self.support).get("/api/v1/questions/editor-dashboard/").status_code == 403
        assert APIClient().get("/api/v1/questions/editor-dashboard/").status_code == 401

        inactive_editor = _mk_user("inactive.ed@ptlens.test", ROLE_CONTENT_EDITOR, active=False, suspended=True)
        assert _client(inactive_editor).get("/api/v1/questions/editor-dashboard/").status_code in (401, 403)
