import uuid
import pytest
from django.core.exceptions import PermissionDenied
from django.db import IntegrityError
from django.urls import reverse

from apps.audit.models import AuditLog
from apps.audit.services import record_audit_event
from apps.roles.constants import (
    ROLE_ADMINISTRATOR,
    ROLE_CANDIDATE,
    ROLE_CONTENT_EDITOR,
    ROLE_REVIEWER,
    ROLE_SUPPORT,
)
from apps.roles.models import Role, UserRole


@pytest.mark.django_db
class TestRBACAndDatabase:
    def test_all_five_system_roles_seeded(self, seeded_roles):
        expected = {
            ROLE_ADMINISTRATOR,
            ROLE_CONTENT_EDITOR,
            ROLE_REVIEWER,
            ROLE_SUPPORT,
            ROLE_CANDIDATE,
        }
        assert expected.issubset(set(seeded_roles.keys()))

    def test_user_uses_uuid_primary_key(self, make_user):
        user = make_user("uuid@ptlens.test")
        assert isinstance(user.id, uuid.UUID)

    def test_duplicate_user_role_constraint(self, make_user, seeded_roles):
        user = make_user("roledup@ptlens.test", role_code=ROLE_CANDIDATE)
        with pytest.raises(IntegrityError):
            UserRole.objects.create(user=user, role=seeded_roles[ROLE_CANDIDATE])

    def test_candidate_cannot_access_admin_endpoints(self, make_user, auth_client):
        candidate = make_user("cand@ptlens.test", role_code=ROLE_CANDIDATE)
        client = auth_client(candidate)
        assert client.get(reverse("admin-roles-list")).status_code == 403
        assert client.get(reverse("admin-users-list")).status_code == 403
        assert client.get(reverse("admin-platform-config")).status_code == 403
        assert client.get(reverse("audit-log-list")).status_code == 403
        assert client.get(reverse("editorial-workspace-status")).status_code == 403

    def test_support_cannot_access_restricted_config_or_audit(self, make_user, auth_client):
        support = make_user("support@ptlens.test", role_code=ROLE_SUPPORT)
        client = auth_client(support)
        # Support CAN list users for troubleshooting
        assert client.get(reverse("admin-users-list")).status_code == 200
        # Support CANNOT access restricted platform config, role mutation, or audit logs
        assert client.get(reverse("admin-platform-config")).status_code == 403
        assert client.get(reverse("admin-roles-list")).status_code == 403
        assert client.get(reverse("audit-log-list")).status_code == 403

    def test_content_editor_and_reviewer_boundaries(self, make_user, auth_client):
        editor = make_user("editor@ptlens.test", role_code=ROLE_CONTENT_EDITOR)
        reviewer = make_user("reviewer@ptlens.test", role_code=ROLE_REVIEWER)

        for user in (editor, reviewer):
            client = auth_client(user)
            assert client.get(reverse("editorial-workspace-status")).status_code == 200
            assert client.get(reverse("admin-platform-config")).status_code == 403
            assert client.get(reverse("admin-users-list")).status_code == 403
            assert client.get(reverse("audit-log-list")).status_code == 403

    def test_administrator_permissions_and_role_assignment(self, make_user, auth_client):
        admin = make_user("admin@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        candidate = make_user("promote@ptlens.test", role_code=ROLE_CANDIDATE)
        client = auth_client(admin)

        assert client.get(reverse("admin-roles-list")).status_code == 200
        assert client.get(reverse("admin-users-list")).status_code == 200
        assert client.get(reverse("admin-platform-config")).status_code == 200
        assert client.get(reverse("audit-log-list")).status_code == 200

        assign_resp = client.post(
            reverse("admin-user-role-assign", args=[candidate.id]),
            {"role_code": ROLE_REVIEWER, "reason": "Promoted for Q1 review cycle"},
            format="json",
        )
        assert assign_resp.status_code == 201
        assert candidate.user_roles.filter(role__code=ROLE_REVIEWER).exists()
        assert AuditLog.objects.filter(
            action="ROLE_ASSIGNED", entity_id=str(candidate.id)
        ).exists()

        # Self-demotion blocked
        self_revoke = client.delete(
            reverse("admin-user-role-revoke", args=[admin.id, ROLE_ADMINISTRATOR])
        )
        assert self_revoke.status_code == 400

    def test_audit_log_is_immutable(self, make_user):
        admin = make_user("audit@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        entry = record_audit_event(
            action="SECURITY_CHECK",
            entity_type="System",
            entity_id="phase-1",
            actor=admin,
        )
        entry.reason = "tampered"
        with pytest.raises(PermissionDenied):
            entry.save()
        with pytest.raises(PermissionDenied):
            entry.delete()
