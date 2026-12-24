from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.assessments.models import (
    Assessment,
    AssessmentItem,
    AssessmentStatus,
    AssessmentVersion,
    ReportReleaseMode,
)
from apps.commerce.models import (
    Entitlement,
    EntitlementSource,
    EntitlementStatus,
    Product,
    ProductAssessmentMapping,
)
from apps.questions.models import Question, QuestionStatus
from apps.roles.constants import ROLE_ADMINISTRATOR

User = get_user_model()

DEMO_ASSESSMENT_SPECS = [
    {
        "code": "PTL-ASM-FOUNDATIONS",
        "title": "PTLens Professional Foundations – Demo Assessment",
        "description": "[DEMO] 15-question foundations assessment (5 Easy, 7 Medium, 3 Hard).",
        "instructions": (
            "This is a synthetic DEMO assessment. Answer all 15 questions within 20 minutes. "
            "You may flag questions and revisit them before final submission. Progress autosaves continuously."
        ),
        "duration_minutes": 20,
        "permitted_attempts": 3,
        "question_codes": [f"PTL-DEMO-{i:03d}" for i in range(1, 16)],
        "product_code": "PROD-DEMO-FOUNDATIONS",
    },
    {
        "code": "PTL-ASM-REASONING",
        "title": "PTLens Applied Reasoning – Demo Assessment",
        "description": "[DEMO] 15-question applied reasoning assessment (4 Easy, 7 Medium, 4 Hard).",
        "instructions": (
            "This is a synthetic DEMO assessment. Answer all 15 questions within 25 minutes. "
            "Take care to review logic and quantitative constraints before submitting."
        ),
        "duration_minutes": 25,
        "permitted_attempts": 3,
        "question_codes": [f"PTL-DEMO-{i:03d}" for i in range(16, 31)],
        "product_code": "PROD-DEMO-REASONING",
    },
    {
        "code": "PTL-ASM-SCENARIOS",
        "title": "PTLens Professional Scenarios – Demo Assessment",
        "description": "[DEMO] 15-question scenario judgment assessment (3 Easy, 7 Medium, 5 Hard).",
        "instructions": (
            "This is a synthetic DEMO assessment. Answer all 15 questions within 30 minutes. "
            "Evaluate each scenario against professional, compliance, and auditability principles."
        ),
        "duration_minutes": 30,
        "permitted_attempts": 3,
        "question_codes": [f"PTL-DEMO-{i:03d}" for i in range(31, 46)],
        "product_code": "PROD-DEMO-SCENARIOS",
    },
]

DEMO_CANDIDATE_EMAILS = [f"demo.candidate0{i}@example.com" for i in range(1, 6)]


class Command(BaseCommand):
    help = "Idempotently seed 3 immutable published DEMO assessments and grant demo candidate entitlements."

    def add_arguments(self, parser):
        parser.add_argument("--allow-non-debug", action="store_true")

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.DEBUG and not options["allow_non_debug"]:
            raise CommandError("Refusing to seed demo assessments when DEBUG=False. Pass --allow-non-debug for staging.")

        call_command("seed_demo_questions", allow_non_debug=options["allow_non_debug"])
        call_command("seed_demo_candidates", allow_non_debug=options["allow_non_debug"])

        admin = User.objects.filter(user_roles__role__code=ROLE_ADMINISTRATOR).first()
        demo_candidates = list(User.objects.filter(email__in=DEMO_CANDIDATE_EMAILS))
        now = timezone.now()

        created_count = 0
        entitlements_created = 0

        for spec in DEMO_ASSESSMENT_SPECS:
            questions = list(
                Question.objects.filter(
                    question_code__in=spec["question_codes"],
                    status=QuestionStatus.APPROVED,
                    published_version__isnull=False,
                )
                .select_related("published_version")
                .order_by("question_code")
            )
            if len(questions) != 15:
                raise CommandError(
                    f"Assessment {spec['code']} expected 15 approved questions, found {len(questions)}."
                )

            assessment = Assessment.objects.filter(code=spec["code"]).first()
            if not assessment:
                assessment = Assessment.objects.create(
                    code=spec["code"],
                    title=spec["title"],
                    description=spec["description"],
                    instructions=spec["instructions"],
                    status=AssessmentStatus.PUBLISHED,
                    latest_version_number=1,
                    created_by=admin,
                    updated_by=admin,
                )
                version = AssessmentVersion.objects.create(
                    assessment=assessment,
                    version_number=1,
                    title=spec["title"],
                    description=spec["description"],
                    instructions=spec["instructions"],
                    question_count=len(questions),
                    duration_minutes=spec["duration_minutes"],
                    permitted_attempts=spec["permitted_attempts"],
                    access_start=now - timedelta(days=1),
                    access_end=now + timedelta(days=365),
                    randomize_questions=True,
                    randomize_options=True,
                    report_release_mode=ReportReleaseMode.IMMEDIATE,
                    status=AssessmentStatus.PUBLISHED,
                    is_locked=False,
                    published_at=now,
                    published_by=admin,
                )
                for idx, q in enumerate(questions, start=1):
                    AssessmentItem.objects.create(
                        assessment_version=version,
                        question=q,
                        question_version=q.published_version,
                        display_order=idx,
                    )
                version.is_locked = True
                version.save(update_fields=["is_locked", "updated_at"])

                assessment.current_version = version
                assessment.published_version = version
                assessment.save(update_fields=["current_version", "published_version", "updated_at"])
                created_count += 1

            # Separate Product -> Assessment mapping + free demo entitlements
            product, _ = Product.objects.update_or_create(
                code=spec["product_code"],
                defaults={
                    "name": f"{spec['title']} Access",
                    "description": "[DEMO] Synthetic product granting access to demo assessment.",
                    "price": Decimal("0.00"),
                    "currency": "USD",
                    "access_duration_days": 365,
                    "permitted_attempts": spec["permitted_attempts"],
                    "is_active": True,
                },
            )
            ProductAssessmentMapping.objects.get_or_create(product=product, assessment=assessment)

            for cand in demo_candidates:
                _, e_created = Entitlement.objects.get_or_create(
                    candidate=cand,
                    assessment=assessment,
                    source=EntitlementSource.FREE,
                    defaults={
                        "product": product,
                        "status": EntitlementStatus.ACTIVE,
                        "permitted_attempts": spec["permitted_attempts"],
                        "starts_at": now - timedelta(days=1),
                        "expires_at": now + timedelta(days=365),
                        "granted_by": admin,
                        "reason": "[DEMO] Seeded access for demo candidate account.",
                    },
                )
                if e_created:
                    entitlements_created += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Demo assessments seeded: {len(DEMO_ASSESSMENT_SPECS)} total ({created_count} newly created), {entitlements_created} new demo entitlements."
            )
        )
