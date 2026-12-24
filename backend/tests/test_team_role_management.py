import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from apps.accounts.models import PasswordResetToken, UserProfile
from apps.audit.models import AuditLog
from apps.roles.constants import (
    ROLE_ADMINISTRATOR,
    ROLE_CANDIDATE,
    ROLE_CONTENT_EDITOR,
    ROLE_REVIEWER,
    ROLE_SUPPORT,
)
from django.core.management import call_command

from apps.roles.models import Role, UserRole

User = get_user_model()


def _create_user_with_role(email: str, password: str, role_code: str, first_name="Test", last_name="User"):
    user = User.objects.create_user(
        email=email,
        password=password,
        is_active=True,
        is_email_verified=True,
    )
    UserProfile.objects.create(
        user=user,
        first_name=first_name,
        last_name=last_name,
        display_name=f"{first_name} {last_name}".strip(),
    )
    role = Role.objects.get(code=role_code)
    UserRole.objects.create(user=user, role=role)
    return user


def _auth_client(user) -> APIClient:
    client = APIClient()
    client.force_authenticate(user=user)
    return client


@pytest.mark.django_db
class TestTeamAndRoleManagement:
    def setup_method(self):
        call_command("seed_roles")
        self.admin = _create_user_with_role(
            "admin.team@ptlens.test", "StrongPass!1234", ROLE_ADMINISTRATOR, "Admin", "Owner"
        )
        self.admin_client = _auth_client(self.admin)

    def test_create_all_three_staff_roles_and_invitation(self):
        for role_code, email in [
            (ROLE_CONTENT_EDITOR, "editor1@ptlens.test"),
            (ROLE_REVIEWER, "reviewer1@ptlens.test"),
            (ROLE_SUPPORT, "support1@ptlens.test"),
        ]:
            resp = self.admin_client.post(
                "/api/v1/admin/staff/",
                {
                    "first_name": "Staff",
                    "last_name": role_code.title(),
                    "email": email,
                    "role": role_code,
                    "is_active": True,
                    "send_invitation": True,
                },
                format="json",
            )
            assert resp.status_code == 201, resp.data
            assert resp.data["email"] == email
            assert resp.data["role"] == role_code
            assert resp.data["status"] == "ACTIVE"
            assert "password" not in resp.data

            created_user = User.objects.get(email=email)
            assert not created_user.has_usable_password()
            assert PasswordResetToken.objects.filter(user=created_user, used_at__isnull=True).exists()
            assert AuditLog.objects.filter(action="STAFF_CREATED", entity_id=str(created_user.id)).exists()
            assert AuditLog.objects.filter(action="STAFF_INVITATION_SENT", entity_id=str(created_user.id)).exists()

        stats = self.admin_client.get("/api/v1/admin/staff/statistics/")
        assert stats.status_code == 200
        assert stats.data["total_staff"] == 3
        assert stats.data["active_staff"] == 3
        assert stats.data["inactive_staff"] == 0
        dist = {item["role"]: item["count"] for item in stats.data["role_distribution"]}
        assert dist[ROLE_CONTENT_EDITOR] == 1
        assert dist[ROLE_REVIEWER] == 1
        assert dist[ROLE_SUPPORT] == 1

    def test_reject_admin_and_candidate_roles_on_create(self):
        for forbidden_role in [ROLE_ADMINISTRATOR, ROLE_CANDIDATE, "SUPERADMIN"]:
            resp = self.admin_client.post(
                "/api/v1/admin/staff/",
                {
                    "first_name": "Bad",
                    "last_name": "Role",
                    "email": f"bad.{forbidden_role.lower()}@ptlens.test",
                    "role": forbidden_role,
                },
                format="json",
            )
            assert resp.status_code == 400

    def test_reject_duplicate_email(self):
        _create_user_with_role("dup@ptlens.test", "StrongPass!1234", ROLE_REVIEWER)
        resp = self.admin_client.post(
            "/api/v1/admin/staff/",
            {
                "first_name": "Dup",
                "last_name": "User",
                "email": "DUP@ptlens.test",
                "role": ROLE_SUPPORT,
            },
            format="json",
        )
        assert resp.status_code == 400

    def test_edit_staff_and_role_change_audit(self):
        staff = _create_user_with_role("ed@ptlens.test", "StrongPass!1234", ROLE_CONTENT_EDITOR, "Ed", "Old")
        resp = self.admin_client.patch(
            f"/api/v1/admin/staff/{staff.id}/",
            {
                "first_name": "Edward",
                "last_name": "New",
                "role": ROLE_REVIEWER,
            },
            format="json",
        )
        assert resp.status_code == 200, resp.data
        assert resp.data["first_name"] == "Edward"
        assert resp.data["last_name"] == "New"
        assert resp.data["role"] == ROLE_REVIEWER

        staff.refresh_from_db()
        assert ROLE_REVIEWER in staff.role_codes
        assert ROLE_CONTENT_EDITOR not in staff.role_codes

        role_audit = AuditLog.objects.filter(action="STAFF_ROLE_CHANGED", entity_id=str(staff.id)).first()
        assert role_audit is not None
        assert role_audit.metadata["old_role"] == ROLE_CONTENT_EDITOR
        assert role_audit.metadata["new_role"] == ROLE_REVIEWER
        assert AuditLog.objects.filter(action="STAFF_UPDATED", entity_id=str(staff.id)).exists()

        # Promoting staff to ADMINISTRATOR via edit must be blocked
        promote = self.admin_client.patch(
            f"/api/v1/admin/staff/{staff.id}/",
            {"role": ROLE_ADMINISTRATOR},
            format="json",
        )
        assert promote.status_code == 400

    def test_deactivate_blocks_login_and_reactivate_restores_access(self):
        staff = _create_user_with_role("sup@ptlens.test", "StrongPass!1234", ROLE_SUPPORT)

        deact = self.admin_client.post(
            f"/api/v1/admin/staff/{staff.id}/deactivate/",
            {"reason": "Offboarding completed"},
            format="json",
        )
        assert deact.status_code == 200
        assert deact.data["status"] == "INACTIVE"
        assert deact.data["is_suspended"] is True
        assert AuditLog.objects.filter(action="STAFF_DEACTIVATED", entity_id=str(staff.id)).exists()

        anon = APIClient()
        blocked_login = anon.post(
            "/api/v1/auth/login/",
            {"email": "sup@ptlens.test", "password": "StrongPass!1234"},
            format="json",
        )
        assert blocked_login.status_code in (400, 401, 403)

        react = self.admin_client.post(f"/api/v1/admin/staff/{staff.id}/reactivate/", {}, format="json")
        assert react.status_code == 200
        assert react.data["status"] == "ACTIVE"
        assert react.data["is_suspended"] is False
        assert AuditLog.objects.filter(action="STAFF_REACTIVATED", entity_id=str(staff.id)).exists()

        ok_login = anon.post(
            "/api/v1/auth/login/",
            {"email": "sup@ptlens.test", "password": "StrongPass!1234"},
            format="json",
        )
        assert ok_login.status_code == 200

    def test_delete_archives_staff_and_preserves_record(self):
        staff = _create_user_with_role("arch@ptlens.test", "StrongPass!1234", ROLE_REVIEWER)
        resp = self.admin_client.delete(f"/api/v1/admin/staff/{staff.id}/")
        assert resp.status_code == 200
        assert resp.data["archived"] is True

        staff.refresh_from_db()
        assert staff.is_active is False
        assert staff.is_suspended is True
        assert AuditLog.objects.filter(action="STAFF_DELETED", entity_id=str(staff.id)).exists()

    def test_self_and_other_admin_protection(self):
        other_admin = _create_user_with_role("admin2@ptlens.test", "StrongPass!1234", ROLE_ADMINISTRATOR)

        assert self.admin_client.delete(f"/api/v1/admin/staff/{self.admin.id}/").status_code == 400
        assert self.admin_client.post(f"/api/v1/admin/staff/{self.admin.id}/deactivate/").status_code == 400
        assert self.admin_client.delete(f"/api/v1/admin/staff/{other_admin.id}/").status_code == 403
        assert self.admin_client.patch(
            f"/api/v1/admin/staff/{other_admin.id}/",
            {"first_name": "Nope"},
            format="json",
        ).status_code == 403

    def test_non_admin_roles_are_forbidden(self):
        for role_code in [ROLE_CANDIDATE, ROLE_CONTENT_EDITOR, ROLE_REVIEWER, ROLE_SUPPORT]:
            u = _create_user_with_role(f"{role_code.lower()}@ptlens.test", "StrongPass!1234", role_code)
            c = _auth_client(u)
            assert c.get("/api/v1/admin/staff/").status_code == 403
            assert c.get("/api/v1/admin/staff/statistics/").status_code == 403
            assert c.post(
                "/api/v1/admin/staff/",
                {"first_name": "X", "email": "x@ptlens.test", "role": ROLE_SUPPORT},
                format="json",
            ).status_code == 403

        assert APIClient().get("/api/v1/admin/staff/").status_code == 401

    def test_search_filter_and_pagination(self):
        _create_user_with_role("alice.editor@ptlens.test", "StrongPass!1234", ROLE_CONTENT_EDITOR, "Alice", "Smith")
        _create_user_with_role("bob.review@ptlens.test", "StrongPass!1234", ROLE_REVIEWER, "Bob", "Jones")
        inactive_sup = _create_user_with_role("carol.sup@ptlens.test", "StrongPass!1234", ROLE_SUPPORT, "Carol", "Lee")
        inactive_sup.is_active = False
        inactive_sup.is_suspended = True
        inactive_sup.save(update_fields=["is_active", "is_suspended"])

        by_search = self.admin_client.get("/api/v1/admin/staff/?search=alice")
        assert by_search.status_code == 200
        assert by_search.data["count"] == 1
        assert by_search.data["results"][0]["email"] == "alice.editor@ptlens.test"

        by_role = self.admin_client.get(f"/api/v1/admin/staff/?role={ROLE_REVIEWER}")
        assert by_role.status_code == 200
        assert by_role.data["count"] == 1

        by_status = self.admin_client.get("/api/v1/admin/staff/?status=inactive")
        assert by_status.status_code == 200
        assert by_status.data["count"] == 1
        assert by_status.data["results"][0]["email"] == "carol.sup@ptlens.test"

    def test_direct_password_creation_for_all_staff_roles_and_login(self):
        anon = APIClient()
        for role_code, email in [
            (ROLE_CONTENT_EDITOR, "dir.editor@ptlens.test"),
            (ROLE_REVIEWER, "dir.reviewer@ptlens.test"),
            (ROLE_SUPPORT, "dir.support@ptlens.test"),
        ]:
            resp = self.admin_client.post(
                "/api/v1/admin/staff/",
                {
                    "first_name": "Direct",
                    "last_name": role_code.title(),
                    "email": email,
                    "role": role_code,
                    "send_invitation": False,
                    "is_active": True,
                    "password": "VeryStrongPassword!99",
                    "confirm_password": "VeryStrongPassword!99",
                },
                format="json",
            )
            assert resp.status_code == 201, resp.data
            assert resp.data["password_setup_pending"] is False
            assert resp.data["invitation_status"] == "NOT_APPLICABLE"
            assert "password" not in resp.data
            assert "confirm_password" not in resp.data

            u = User.objects.get(email=email)
            assert u.has_usable_password()
            assert u.password != "VeryStrongPassword!99"

            audit = AuditLog.objects.filter(action="STAFF_CREATED", entity_id=str(u.id)).first()
            assert audit is not None
            assert audit.metadata["onboarding_mode"] == "DIRECT_PASSWORD"
            assert "VeryStrongPassword!99" not in str(audit.metadata)

            bad_login = anon.post(
                "/api/v1/auth/login/",
                {"email": email, "password": "WrongPassword!11"},
                format="json",
            )
            assert bad_login.status_code == 400

            good_login = anon.post(
                "/api/v1/auth/login/",
                {"email": email, "password": "VeryStrongPassword!99"},
                format="json",
            )
            assert good_login.status_code == 200
            assert good_login.data["user"]["primary_role"] == role_code

    def test_direct_password_validation_and_invalid_combinations(self):
        # Missing password in direct mode
        r1 = self.admin_client.post(
            "/api/v1/admin/staff/",
            {
                "first_name": "NoPass",
                "email": "nopass@ptlens.test",
                "role": ROLE_SUPPORT,
                "send_invitation": False,
            },
            format="json",
        )
        assert r1.status_code == 400

        # Mismatch
        r2 = self.admin_client.post(
            "/api/v1/admin/staff/",
            {
                "first_name": "Mismatch",
                "email": "mismatch@ptlens.test",
                "role": ROLE_REVIEWER,
                "send_invitation": False,
                "password": "VeryStrongPassword!99",
                "confirm_password": "DifferentPassword!99",
            },
            format="json",
        )
        assert r2.status_code == 400

        # Weak password
        r3 = self.admin_client.post(
            "/api/v1/admin/staff/",
            {
                "first_name": "Weak",
                "email": "weak@ptlens.test",
                "role": ROLE_CONTENT_EDITOR,
                "send_invitation": False,
                "password": "password",
                "confirm_password": "password",
            },
            format="json",
        )
        assert r3.status_code == 400

        # Password provided alongside invitation mode
        r4 = self.admin_client.post(
            "/api/v1/admin/staff/",
            {
                "first_name": "Both",
                "email": "both@ptlens.test",
                "role": ROLE_SUPPORT,
                "send_invitation": True,
                "password": "VeryStrongPassword!99",
                "confirm_password": "VeryStrongPassword!99",
            },
            format="json",
        )
        assert r4.status_code == 400

    def test_inactive_direct_password_staff_cannot_login(self):
        resp = self.admin_client.post(
            "/api/v1/admin/staff/",
            {
                "first_name": "Inactive",
                "email": "inactive.dir@ptlens.test",
                "role": ROLE_REVIEWER,
                "send_invitation": False,
                "is_active": False,
                "password": "VeryStrongPassword!99",
                "confirm_password": "VeryStrongPassword!99",
            },
            format="json",
        )
        assert resp.status_code == 201
        assert resp.data["status"] == "INACTIVE"

        login_resp = APIClient().post(
            "/api/v1/auth/login/",
            {"email": "inactive.dir@ptlens.test", "password": "VeryStrongPassword!99"},
            format="json",
        )
        assert login_resp.status_code in (400, 401, 403)

    def test_invitation_setup_single_use_and_resend(self, monkeypatch):
        from apps.roles import staff_views

        captured_tokens = []
        orig_issue = PasswordResetToken.issue

        def spy_issue(user, ttl_hours=24):
            inst, raw = orig_issue(user, ttl_hours=ttl_hours)
            captured_tokens.append(raw)
            return inst, raw

        monkeypatch.setattr(PasswordResetToken, "issue", classmethod(lambda cls, user, ttl_hours=24: spy_issue(user, ttl_hours)))

        resp = self.admin_client.post(
            "/api/v1/admin/staff/",
            {
                "first_name": "Invite",
                "last_name": "Staff",
                "email": "invite.flow@ptlens.test",
                "role": ROLE_REVIEWER,
                "send_invitation": True,
                "is_active": True,
            },
            format="json",
        )
        assert resp.status_code == 201
        assert resp.data["password_setup_pending"] is True
        assert resp.data["invitation_status"] == "SENT"
        first_token = captured_tokens[-1]

        # Simulate email failure on resend
        monkeypatch.setattr(staff_views, "send_mail", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("SMTP down")))
        fail_resend = self.admin_client.post(f"/api/v1/admin/staff/{resp.data['id']}/resend-invitation/", {})
        assert fail_resend.status_code == 502

        # Restore working email and resend again
        monkeypatch.setattr(staff_views, "send_mail", lambda *a, **k: 1)
        ok_resend = self.admin_client.post(f"/api/v1/admin/staff/{resp.data['id']}/resend-invitation/", {})
        assert ok_resend.status_code == 200
        second_token = captured_tokens[-1]

        # Old token must now be invalid
        anon = APIClient()
        old_use = anon.post(
            "/api/v1/auth/password/reset/",
            {
                "token": first_token,
                "new_password": "NewSecurePassword!42",
                "new_password_confirm": "NewSecurePassword!42",
            },
            format="json",
        )
        assert old_use.status_code == 400

        # New token succeeds once
        good_use = anon.post(
            "/api/v1/auth/password/reset/",
            {
                "token": second_token,
                "new_password": "NewSecurePassword!42",
                "new_password_confirm": "NewSecurePassword!42",
            },
            format="json",
        )
        assert good_use.status_code == 200

        # Reusing the same token must fail
        reuse = anon.post(
            "/api/v1/auth/password/reset/",
            {
                "token": second_token,
                "new_password": "AnotherPassword!42",
                "new_password_confirm": "AnotherPassword!42",
            },
            format="json",
        )
        assert reuse.status_code == 400

        # Login now succeeds with the centralized login endpoint
        login_resp = anon.post(
            "/api/v1/auth/login/",
            {"email": "invite.flow@ptlens.test", "password": "NewSecurePassword!42"},
            format="json",
        )
        assert login_resp.status_code == 200
        assert login_resp.data["user"]["primary_role"] == ROLE_REVIEWER

        # Resending after password is already set must be rejected
        resend_after = self.admin_client.post(f"/api/v1/admin/staff/{resp.data['id']}/resend-invitation/", {})
        assert resend_after.status_code == 400

    def test_centralized_login_returns_primary_role_for_all_five_roles(self, monkeypatch):
        from apps.accounts.throttles import LoginRateThrottle

        monkeypatch.setattr(LoginRateThrottle, "allow_request", lambda self, request, view: True)
        anon = APIClient()
        for role_code in [ROLE_ADMINISTRATOR, ROLE_CONTENT_EDITOR, ROLE_REVIEWER, ROLE_SUPPORT, ROLE_CANDIDATE]:
            email = f"login.{role_code.lower()}@ptlens.test"
            _create_user_with_role(email, "StrongPass!1234", role_code)
            resp = anon.post(
                "/api/v1/auth/login/",
                {"email": email, "password": "StrongPass!1234"},
                format="json",
            )
            assert resp.status_code == 200
            assert resp.data["user"]["primary_role"] == role_code
