import uuid
import pytest
from django.core.exceptions import PermissionDenied
from django.urls import reverse

from apps.assessment_events.models import AssessmentEvent
from apps.roles.constants import ROLE_ADMINISTRATOR, ROLE_CANDIDATE, ROLE_SUPPORT


@pytest.mark.django_db
class TestAssessmentEventsPoC:
    def test_unauthorized_event_submission_rejected(self, api_client):
        resp = api_client.post(
            reverse("assessment-events-list-create"),
            {
                "client_event_id": "unauth-001",
                "event_type": "QUESTION_VIEWED",
                "client_timestamp": "2026-12-19T10:30:00Z",
                "sequence_number": 1,
                "payload": {},
            },
            format="json",
        )
        assert resp.status_code == 401

    def test_ingest_all_six_event_types_and_preserve_ordering_and_payload(
        self, make_user, auth_client
    ):
        candidate = make_user("events@ptlens.test", role_code=ROLE_CANDIDATE)
        client = auth_client(candidate)
        attempt_id = str(uuid.uuid4())
        question_id = str(uuid.uuid4())

        scenarios = [
            (1, "ATTEMPT_CREATED", {"source": "poc_script"}),
            (2, "QUESTION_VIEWED", {"duration_ms": 0}),
            (3, "ANSWER_SELECTED", {"selected_option": "B"}),
            (4, "ANSWER_CHANGED", {"previous_option": "B", "selected_option": "D"}),
            (5, "QUESTION_FLAGGED", {"flag_reason": "review_later"}),
            (6, "QUESTION_UNFLAGGED", {"flag_cleared": True}),
            (7, "QUESTION_NAVIGATED", {"from_question": "Q1", "to_question": "Q2"}),
            (8, "QUESTION_REVISITED", {"visit_index": 2, "selected_option": "D"}),
        ]

        for seq, event_type, payload in scenarios:
            resp = client.post(
                reverse("assessment-events-list-create"),
                {
                    "client_event_id": f"evt-{attempt_id[:8]}-{seq:03d}",
                    "event_type": event_type,
                    "attempt_id": attempt_id,
                    "question_id": question_id,
                    "client_timestamp": f"2026-12-19T10:30:0{seq}Z",
                    "sequence_number": seq,
                    "payload": payload,
                },
                format="json",
            )
            assert resp.status_code == 201
            assert resp.data["server_received_at"] is not None
            assert resp.data["payload"] == payload

        list_resp = client.get(
            f"{reverse('assessment-events-list-create')}?attempt_id={attempt_id}"
        )
        assert list_resp.status_code == 200
        results = list_resp.data["results"]
        assert len(results) == 8
        assert [r["sequence_number"] for r in results] == [1, 2, 3, 4, 5, 6, 7, 8]
        assert [r["event_type"] for r in results] == [s[1] for s in scenarios]
        assert results[3]["payload"] == {"previous_option": "B", "selected_option": "D"}

    def test_duplicate_client_event_id_rejected_with_409(self, make_user, auth_client):
        candidate = make_user("idemp@ptlens.test", role_code=ROLE_CANDIDATE)
        client = auth_client(candidate)
        event_payload = {
            "client_event_id": "unique-event-001",
            "event_type": "ANSWER_SELECTED",
            "client_timestamp": "2026-12-19T10:30:00Z",
            "sequence_number": 1,
            "payload": {"selected_option": "B"},
        }
        first = client.post(
            reverse("assessment-events-list-create"), event_payload, format="json"
        )
        assert first.status_code == 201

        second = client.post(
            reverse("assessment-events-list-create"), event_payload, format="json"
        )
        assert second.status_code == 409
        assert second.data["error"]["code"] == "DUPLICATE_EVENT"
        assert AssessmentEvent.objects.filter(
            user=candidate, client_event_id="unique-event-001"
        ).count() == 1

    def test_event_visibility_isolation(self, make_user, auth_client):
        alice = make_user("alice@ptlens.test", role_code=ROLE_CANDIDATE)
        bob = make_user("bob@ptlens.test", role_code=ROLE_CANDIDATE)
        support = make_user("sup-evt@ptlens.test", role_code=ROLE_SUPPORT)
        admin = make_user("adm-evt@ptlens.test", role_code=ROLE_ADMINISTRATOR)

        alice_event_resp = auth_client(alice).post(
            reverse("assessment-events-list-create"),
            {
                "client_event_id": "alice-001",
                "event_type": "QUESTION_VIEWED",
                "client_timestamp": "2026-12-19T10:30:00Z",
                "sequence_number": 1,
                "payload": {},
            },
            format="json",
        )
        event_id = alice_event_resp.data["id"]

        # Bob cannot view Alice's event
        assert (
            auth_client(bob).get(reverse("assessment-event-detail", args=[event_id])).status_code
            == 403
        )
        assert auth_client(bob).get(reverse("assessment-events-list-create")).data["count"] == 0

        # Support and Admin CAN view Alice's event
        assert (
            auth_client(support).get(reverse("assessment-event-detail", args=[event_id])).status_code
            == 200
        )
        assert (
            auth_client(admin).get(reverse("assessment-event-detail", args=[event_id])).status_code
            == 200
        )

    def test_assessment_event_is_append_only(self, make_user, auth_client):
        candidate = make_user("append@ptlens.test", role_code=ROLE_CANDIDATE)
        resp = auth_client(candidate).post(
            reverse("assessment-events-list-create"),
            {
                "client_event_id": "immutable-001",
                "event_type": "ANSWER_SELECTED",
                "client_timestamp": "2026-12-19T10:30:00Z",
                "sequence_number": 1,
                "payload": {"selected_option": "A"},
            },
            format="json",
        )
        event = AssessmentEvent.objects.get(id=resp.data["id"])
        event.payload = {"selected_option": "C"}
        with pytest.raises(PermissionDenied):
            event.save()
        with pytest.raises(PermissionDenied):
            event.delete()

    def test_server_generated_sequence_number(self, make_user, auth_client):
        candidate = make_user("seq@ptlens.test", role_code=ROLE_CANDIDATE)
        client = auth_client(candidate)
        attempt_id = str(uuid.uuid4())

        r1 = client.post(
            reverse("assessment-events-list-create"),
            {
                "client_event_id": "auto-seq-1",
                "event_type": "ATTEMPT_CREATED",
                "attempt_id": attempt_id,
                "client_timestamp": "2026-12-21T10:00:00Z",
                "payload": {},
            },
            format="json",
        )
        r2 = client.post(
            reverse("assessment-events-list-create"),
            {
                "client_event_id": "auto-seq-2",
                "event_type": "QUESTION_NAVIGATED",
                "attempt_id": attempt_id,
                "client_timestamp": "2026-12-21T10:00:02Z",
                "payload": {"to_position": 1},
            },
            format="json",
        )
        assert r1.status_code == 201 and r1.data["sequence_number"] == 1
        assert r2.status_code == 201 and r2.data["sequence_number"] == 2
