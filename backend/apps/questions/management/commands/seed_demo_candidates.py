import os
import secrets

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import UserConsent, UserProfile
from apps.candidates.models import CandidateProfile
from apps.roles.constants import ROLE_CANDIDATE
from apps.roles.models import Role, UserRole

User = get_user_model()

DEMO_CANDIDATES = [
    ("demo.candidate01@example.com", "Aarav", "Mehta"),
    ("demo.candidate02@example.com", "Elena", "Rostova"),
    ("demo.candidate03@example.com", "Marcus", "Chen"),
    ("demo.candidate04@example.com", "Priya", "Nair"),
    ("demo.candidate05@example.com", "David", "Okafor"),
]


class Command(BaseCommand):
    help = "Idempotently seed 5 synthetic DEMO candidate accounts (development/staging only)."

    def add_arguments(self, parser):
        parser.add_argument("--allow-non-debug", action="store_true")

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.DEBUG and not options["allow_non_debug"]:
            raise CommandError("Refusing to seed demo candidates when DEBUG=False. Pass --allow-non-debug for staging.")

        call_command("seed_roles")
        candidate_role = Role.objects.get(code=ROLE_CANDIDATE)
        env_password = os.getenv("DEMO_CANDIDATE_PASSWORD")

        created_count = 0
        for idx, (email, first, last) in enumerate(DEMO_CANDIDATES, start=1):
            user = User.objects.filter(email=email).first()
            if not user:
                raw_password = env_password or secrets.token_urlsafe(16)
                user = User.objects.create_user(
                    email=email,
                    password=raw_password,
                    is_active=True,
                    is_email_verified=True,
                    email_verified_at=timezone.now(),
                )
                created_count += 1

            UserProfile.objects.update_or_create(
                user=user,
                defaults={
                    "first_name": first,
                    "last_name": last,
                    "display_name": f"{first} {last} [DEMO]",
                    "phone_number": f"+1-555-010{idx}",
                    "timezone": "UTC",
                    "locale": "en-US",
                },
            )
            UserRole.objects.get_or_create(user=user, role=candidate_role)
            CandidateProfile.objects.update_or_create(
                user=user,
                defaults={
                    "target_exam_name": "PTLens Demo Assessment Suite",
                    "cohort_label": "DEMO-COHORT",
                    "onboarding_completed": True,
                },
            )
            UserConsent.objects.get_or_create(
                user=user,
                consent_type=UserConsent.ConsentType.TERMS_OF_SERVICE,
                version=getattr(settings, "TERMS_VERSION", "2026-12-v1"),
                defaults={"user_agent": "seed_demo_candidates"},
            )
            UserConsent.objects.get_or_create(
                user=user,
                consent_type=UserConsent.ConsentType.PRIVACY_POLICY,
                version=getattr(settings, "PRIVACY_VERSION", "2026-12-v1"),
                defaults={"user_agent": "seed_demo_candidates"},
            )

        self.stdout.write(
            self.style.SUCCESS(
                f"Demo candidates seeded: {len(DEMO_CANDIDATES)} total ({created_count} newly created)."
            )
        )
