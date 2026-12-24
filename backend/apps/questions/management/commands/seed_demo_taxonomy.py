from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.taxonomy.models import TagDimension, TagValue

DEMO_TAXONOMY = [
    {
        "code": "subject",
        "name": "Subject",
        "description": "[DEMO] Primary subject domain for development and testing.",
        "selection_mode": TagDimension.SelectionMode.SINGLE,
        "is_required_for_publish": True,
        "display_order": 1,
        "values": [
            ("professional-knowledge", "Professional Knowledge"),
            ("professional-ethics", "Professional Ethics"),
            ("analytical-reasoning", "Analytical Reasoning"),
        ],
    },
    {
        "code": "topic",
        "name": "Topic",
        "description": "[DEMO] Specific topic classification within a subject.",
        "selection_mode": TagDimension.SelectionMode.SINGLE,
        "is_required_for_publish": True,
        "display_order": 2,
        "values": [
            ("fundamental-concepts", "Fundamental Concepts"),
            ("professional-responsibilities", "Professional Responsibilities"),
            ("decision-making", "Decision Making"),
            ("compliance", "Compliance"),
            ("problem-solving", "Problem Solving"),
            ("applied-reasoning", "Applied Reasoning"),
        ],
    },
    {
        "code": "difficulty",
        "name": "Difficulty",
        "description": "[DEMO] Relative complexity tier for balanced assembly.",
        "selection_mode": TagDimension.SelectionMode.SINGLE,
        "is_required_for_publish": True,
        "display_order": 3,
        "values": [
            ("easy", "Easy"),
            ("medium", "Medium"),
            ("hard", "Hard"),
        ],
    },
    {
        "code": "knowledge-area",
        "name": "Knowledge Area",
        "description": "[DEMO] Cognitive demand category.",
        "selection_mode": TagDimension.SelectionMode.SINGLE,
        "is_required_for_publish": False,
        "display_order": 4,
        "values": [
            ("recall", "Recall"),
            ("understanding", "Understanding"),
            ("application", "Application"),
            ("analysis", "Analysis"),
        ],
    },
    {
        "code": "skill",
        "name": "Skill",
        "description": "[DEMO] Evaluated reasoning or judgment skill.",
        "selection_mode": TagDimension.SelectionMode.MULTIPLE,
        "is_required_for_publish": False,
        "display_order": 5,
        "values": [
            ("critical-thinking", "Critical Thinking"),
            ("logical-reasoning", "Logical Reasoning"),
            ("decision-making", "Decision Making"),
            ("problem-solving", "Problem Solving"),
        ],
    },
    {
        "code": "question-type",
        "name": "Question Type",
        "description": "[DEMO] Pedagogical item framing style.",
        "selection_mode": TagDimension.SelectionMode.SINGLE,
        "is_required_for_publish": False,
        "display_order": 6,
        "values": [
            ("conceptual", "Conceptual"),
            ("scenario-based", "Scenario Based"),
            ("application-based", "Application Based"),
        ],
    },
]


class Command(BaseCommand):
    help = "Idempotently seed 6 DEMO taxonomy dimensions and values (development/staging only)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--allow-non-debug",
            action="store_true",
            help="Explicitly allow running when DEBUG is False (e.g., staging).",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.DEBUG and not options["allow_non_debug"]:
            raise CommandError("Refusing to seed demo taxonomy when DEBUG=False. Pass --allow-non-debug for staging.")

        dims_created = 0
        vals_created = 0

        for dim_def in DEMO_TAXONOMY:
            dim, created = TagDimension.objects.update_or_create(
                code=dim_def["code"],
                defaults={
                    "name": dim_def["name"],
                    "description": dim_def["description"],
                    "selection_mode": dim_def["selection_mode"],
                    "is_required_for_publish": dim_def["is_required_for_publish"],
                    "is_active": True,
                    "display_order": dim_def["display_order"],
                },
            )
            if created:
                dims_created += 1

            for idx, (val_code, val_label) in enumerate(dim_def["values"], start=1):
                _, v_created = TagValue.objects.update_or_create(
                    dimension=dim,
                    code=val_code,
                    defaults={
                        "label": val_label,
                        "description": f"[DEMO] {dim_def['name']} value: {val_label}",
                        "is_active": True,
                        "display_order": idx,
                    },
                )
                if v_created:
                    vals_created += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Demo taxonomy seeded: {len(DEMO_TAXONOMY)} dimensions ({dims_created} new), {vals_created} new values."
            )
        )
