from django.core.management.base import BaseCommand
from django.db import transaction

from apps.roles.constants import ROLE_PERMISSION_MAP, SYSTEM_PERMISSIONS, SYSTEM_ROLES
from apps.roles.models import Permission, Role, RolePermission


class Command(BaseCommand):
    help = "Idempotently initialize PTLens system roles and permissions."

    @transaction.atomic
    def handle(self, *args, **options):
        perm_objects = {}
        created_perms = 0
        for code, name, category in SYSTEM_PERMISSIONS:
            perm, created = Permission.objects.update_or_create(
                code=code,
                defaults={"name": name, "category": category},
            )
            perm_objects[code] = perm
            if created:
                created_perms += 1

        created_roles = 0
        for role_def in SYSTEM_ROLES:
            role, created = Role.objects.update_or_create(
                code=role_def["code"],
                defaults={
                    "name": role_def["name"],
                    "description": role_def["description"],
                    "is_system": True,
                },
            )
            if created:
                created_roles += 1

            desired_codes = set(ROLE_PERMISSION_MAP.get(role.code, []))
            for perm_code in desired_codes:
                RolePermission.objects.get_or_create(
                    role=role,
                    permission=perm_objects[perm_code],
                )
            # Keep system role permissions synchronized
            RolePermission.objects.filter(role=role).exclude(
                permission__code__in=desired_codes
            ).delete()

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {len(SYSTEM_ROLES)} roles ({created_roles} new) and "
                f"{len(SYSTEM_PERMISSIONS)} permissions ({created_perms} new)."
            )
        )
