import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from rest_framework.test import APIClient

from apps.accounts.models import UserProfile
from apps.audit.models import AuditLog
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


def _mk_user(email: str, role_code: str):
    u = User.objects.create_user(
        email=email,
        password="StrongPassword!123",
        is_active=True,
        is_email_verified=True,
    )
    UserProfile.objects.create(user=u, first_name=role_code.title(), last_name="Test", display_name=role_code)
    UserRole.objects.create(user=u, role=Role.objects.get(code=role_code))
    return u


def _client(user) -> APIClient:
    c = APIClient()
    c.force_authenticate(user=user)
    return c


@pytest.mark.django_db
class TestReviewerDashboardAndWorkflow:
    def setup_method(self):
        call_command("seed_roles")
        self.admin = _mk_user("admin.rev@ptlens.test", ROLE_ADMINISTRATOR)
        self.editor = _mk_user("editor.rev@ptlens.test", ROLE_CONTENT_EDITOR)
        self.reviewer = _mk_user("reviewer.rev@ptlens.test", ROLE_REVIEWER)
        self.support = _mk_user("support.rev@ptlens.test", ROLE_SUPPORT)
        self.candidate = _mk_user("cand.rev@ptlens.test", ROLE_CANDIDATE)

    def _create_submitted_question(self, code="Q-REV-1"):
        q = Question.objects.create(
            question_code=code,
            question_type="MCQ_SINGLE",
            status=QuestionStatus.REVIEW,
            latest_version_number=1,
            created_by=self.editor,
            updated_by=self.editor,
        )
        v = QuestionVersion.objects.create(
            question=q,
            version_number=1,
            stem="Which muscle initiates shoulder abduction?",
            explanation="Supraspinatus initiates the first 15 degrees.",
            status=QuestionStatus.REVIEW,
            created_by=self.editor,
        )
        q.current_version = v
        q.save(update_fields=["current_version"])
        return q

    def test_reviewer_full_approve_and_return_workflow(self):
        q_approve = self._create_submitted_question("Q-REV-APP")
        q_return = self._create_submitted_question("Q-REV-RET")
        rev = _client(self.reviewer)

        # Dashboard reflects 2 pending reviews
        dash = rev.get("/api/v1/reviewer/dashboard/")
        assert dash.status_code == 200
        assert dash.data["counts"]["pending_reviews"] == 2

        # Add comment without changing state
        c_resp = rev.post(
            f"/api/v1/reviewer/reviews/{q_approve.id}/comments/",
            {"comment": "Checking anatomical accuracy."},
            format="json",
        )
        assert c_resp.status_code == 201

        # Approve
        app = rev.post(
            f"/api/v1/reviewer/reviews/{q_approve.id}/approve/",
            {"comment": "Clear and accurate."},
            format="json",
        )
        assert app.status_code == 200
        assert app.data["status"] == QuestionStatus.APPROVED
        q_approve.refresh_from_db()
        assert q_approve.published_version.is_locked is True
        assert AuditLog.objects.filter(action="QUESTION_APPROVED", entity_id=str(q_approve.id)).exists()

        # Duplicate approve must fail
        dup = rev.post(f"/api/v1/reviewer/reviews/{q_approve.id}/approve/", {}, format="json")
        assert dup.status_code == 400

        # Return without comment must fail
        no_comment = rev.post(f"/api/v1/reviewer/reviews/{q_return.id}/return/", {"comment": "   "}, format="json")
        assert no_comment.status_code == 400

        # Return with feedback succeeds
        ret = rev.post(
            f"/api/v1/reviewer/reviews/{q_return.id}/return/",
            {"comment": "Please add reference textbook citation."},
            format="json",
        )
        assert ret.status_code == 200
        assert ret.data["status"] == QuestionStatus.DRAFT
        assert QuestionReviewComment.objects.filter(question=q_return, action="REJECTED").exists()

        # My reviews & history reflect real decisions
        mine = rev.get("/api/v1/reviewer/my-reviews/")
        assert mine.status_code == 200
        assert mine.data["count"] == 2

        hist = rev.get("/api/v1/reviewer/history/")
        assert hist.status_code == 200
        assert hist.data["count"] >= 2

    def test_reviewer_rbac_boundaries(self):
        q = self._create_submitted_question("Q-REV-SEC")

        # Non-reviewers blocked from reviewer endpoints
        for non_rev in (self.editor, self.support, self.candidate):
            c = _client(non_rev)
            assert c.get("/api/v1/reviewer/dashboard/").status_code == 403
            assert c.get("/api/v1/reviewer/pending-reviews/").status_code == 403
            assert c.post(f"/api/v1/reviewer/reviews/{q.id}/approve/", {}, format="json").status_code == 403

        # Unauthenticated blocked
        assert APIClient().get("/api/v1/reviewer/dashboard/").status_code == 401

        # Reviewer blocked from admin endpoints
        rev = _client(self.reviewer)
        assert rev.get("/api/v1/admin/staff/").status_code == 403
        assert rev.get("/api/v1/admin/roles/").status_code == 403
        assert rev.get("/api/v1/admin/config/").status_code == 403
