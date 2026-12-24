import uuid
from datetime import timedelta

import pytest
from django.utils import timezone

from apps.assessment_events.models import AssessmentEvent
from apps.assessments.models import Assessment, AssessmentStatus
from apps.notifications.models import Notification, NotificationCategory
from apps.questions.models import Question, QuestionStatus
from apps.roles.constants import (
    ROLE_ADMINISTRATOR,
    ROLE_CANDIDATE,
    ROLE_CONTENT_EDITOR,
)


@pytest.mark.django_db
class TestAdminAnalyticsAndNotifications:
    def test_analytics_summary_returns_real_counts_and_honest_unavailable_states(
        self, make_user, auth_client
    ):
        admin = make_user("admin-analytics@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        cand1 = make_user("cand1@ptlens.test", role_code=ROLE_CANDIDATE)
        make_user("cand2@ptlens.test", role_code=ROLE_CANDIDATE)

        Question.objects.create(
            question_code="Q-A001", status=QuestionStatus.APPROVED, created_by=admin
        )
        Question.objects.create(
            question_code="Q-A002", status=QuestionStatus.DRAFT, created_by=admin
        )
        Assessment.objects.create(
            code="ASM-A001",
            title="Licensure Practice 01",
            status=AssessmentStatus.PUBLISHED,
            created_by=admin,
        )

        attempt_id = uuid.uuid4()
        AssessmentEvent.objects.create(
            user=cand1,
            attempt_id=attempt_id,
            event_type=AssessmentEvent.EventType.ATTEMPT_CREATED,
            client_event_id="evt-1",
            client_timestamp=timezone.now(),
            sequence_number=1,
            payload={},
        )

        client = auth_client(admin)
        resp = client.get("/api/v1/admin/analytics/summary/")
        assert resp.status_code == 200
        metrics = resp.data["metrics"]

        assert metrics["registered_candidates"]["available"] is True
        assert metrics["registered_candidates"]["value"] == 2
        assert metrics["total_questions"]["value"] == 2
        assert metrics["total_questions"]["breakdown"]["approved"] == 1
        assert metrics["total_questions"]["breakdown"]["draft"] == 1
        assert metrics["published_assessments"]["value"] == 1
        assert metrics["total_attempts"]["value"] == 1
        assert metrics["total_attempts"]["source"] == "assessment_events"
        # No fabricated completion numbers
        assert metrics["completed_attempts"]["available"] is False
        assert metrics["completed_attempts"]["value"] is None

    def test_assessment_activity_range_and_outcomes(self, make_user, auth_client):
        admin = make_user("admin-act@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        cand = make_user("cand-act@ptlens.test", role_code=ROLE_CANDIDATE)
        AssessmentEvent.objects.create(
            user=cand,
            attempt_id=uuid.uuid4(),
            event_type=AssessmentEvent.EventType.ATTEMPT_CREATED,
            client_event_id="evt-act-1",
            client_timestamp=timezone.now() - timedelta(days=1),
            sequence_number=1,
            payload={},
        )

        client = auth_client(admin)
        for rng, expected_len in (("7d", 7), ("30d", 30), ("90d", 90)):
            resp = client.get(f"/api/v1/admin/analytics/assessment-activity/?range={rng}")
            assert resp.status_code == 200
            assert resp.data["range"] == rng
            assert len(resp.data["series"]) == expected_len
            assert resp.data["completions_available"] is False

        outcomes_resp = client.get("/api/v1/admin/analytics/attempt-outcomes/")
        assert outcomes_resp.status_code == 200
        assert outcomes_resp.data["available"] is False
        assert outcomes_resp.data["distribution"] == []

    def test_recent_attempts_pagination_and_search(self, make_user, auth_client):
        admin = make_user("admin-rec@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        cand = make_user("ramesh@ptlens.test", role_code=ROLE_CANDIDATE)
        aid = uuid.uuid4()
        AssessmentEvent.objects.create(
            user=cand,
            attempt_id=aid,
            event_type=AssessmentEvent.EventType.ATTEMPT_CREATED,
            client_event_id="evt-rec-1",
            client_timestamp=timezone.now(),
            sequence_number=1,
            payload={},
        )

        client = auth_client(admin)
        resp = client.get("/api/v1/admin/attempts/recent/?page=1&page_size=5&search=ramesh")
        assert resp.status_code == 200
        assert resp.data["count"] == 1
        assert resp.data["results"][0]["attempt_id"] == str(aid)
        assert resp.data["results"][0]["score"] is None
        assert resp.data["results"][0]["status"] == "IN_PROGRESS"

        completed = client.get("/api/v1/admin/attempts/recent/?status=COMPLETED")
        assert completed.status_code == 200
        assert completed.data["count"] == 0

    def test_global_search_permission_filtering(self, make_user, auth_client):
        admin = make_user("admin-s@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        editor = make_user("editor-s@ptlens.test", role_code=ROLE_CONTENT_EDITOR)
        make_user("anitha@ptlens.test", role_code=ROLE_CANDIDATE)
        Assessment.objects.create(
            code="ASM-S100",
            title="Anitha Practice Test",
            status=AssessmentStatus.DRAFT,
            created_by=admin,
        )

        admin_resp = auth_client(admin).get("/api/v1/admin/search/?q=anitha")
        assert admin_resp.status_code == 200
        assert len(admin_resp.data["categories"]["candidates"]) == 1
        assert len(admin_resp.data["categories"]["assessments"]) == 1

        editor_resp = auth_client(editor).get("/api/v1/admin/search/?q=anitha")
        assert editor_resp.status_code == 200
        # Editors cannot search candidate records
        assert editor_resp.data["categories"]["candidates"] == []
        assert len(editor_resp.data["categories"]["assessments"]) == 1

    def test_candidate_blocked_from_admin_analytics_and_search(self, make_user, auth_client):
        cand = make_user("cand-blk@ptlens.test", role_code=ROLE_CANDIDATE)
        client = auth_client(cand)
        for path in (
            "/api/v1/admin/analytics/summary/",
            "/api/v1/admin/analytics/assessment-activity/",
            "/api/v1/admin/analytics/attempt-outcomes/",
            "/api/v1/admin/attempts/recent/",
            "/api/v1/admin/search/?q=test",
        ):
            assert client.get(path).status_code == 403

    def test_notifications_list_and_read_isolation(self, make_user, auth_client):
        admin = make_user("admin-notif@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        other = make_user("other-notif@ptlens.test", role_code=ROLE_CANDIDATE)

        n1 = Notification.objects.create(
            recipient=admin,
            category=NotificationCategory.ASSESSMENT,
            title="Assessment published",
            message="ASM-0001 is now live.",
        )
        Notification.objects.create(
            recipient=admin,
            category=NotificationCategory.SYSTEM,
            title="System check complete",
        )
        n_other = Notification.objects.create(
            recipient=other,
            category=NotificationCategory.SYSTEM,
            title="Private notice",
        )

        client = auth_client(admin)
        resp = client.get("/api/v1/notifications/")
        assert resp.status_code == 200
        assert resp.data["unread_count"] == 2
        assert len(resp.data["results"]) == 2

        # Cannot mark another user's notification as read
        assert client.post(f"/api/v1/notifications/{n_other.id}/read/").status_code == 404

        mark_one = client.post(f"/api/v1/notifications/{n1.id}/read/")
        assert mark_one.status_code == 200
        assert mark_one.data["is_read"] is True

        mark_all = client.post("/api/v1/notifications/read-all/")
        assert mark_all.status_code == 200
        assert mark_all.data["unread_count"] == 0

        after = client.get("/api/v1/notifications/")
        assert after.data["unread_count"] == 0
