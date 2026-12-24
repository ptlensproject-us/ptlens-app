from django.core.management.base import BaseCommand
from django.db import transaction

from apps.taxonomy.models import TagDimension, TagValue

# Neutral sample dimensions strictly for development/MVP framework validation.
# Does NOT contain any PTLens proprietary diagnostic taxonomy.
NEUTRAL_TAXONOMY = [
    {
        "code": "subject",
        "name": "Subject",
        "selection_mode": TagDimension.SelectionMode.SINGLE,
        "is_required_for_publish": True,
        "display_order": 1,
        "values": [
            ("anatomy", "Anatomy", None),
            ("biomechanics", "Biomechanics", None),
            ("clinical-reasoning", "Clinical Reasoning", None),
        ],
    },
    {
        "code": "topic",
        "name": "Topic",
        "selection_mode": TagDimension.SelectionMode.MULTIPLE,
        "is_required_for_publish": False,
        "display_order": 2,
        "values": [
            ("foundations", "Foundations", None),
            ("assessment-methods", "Assessment Methods", "foundations"),
            ("case-analysis", "Case Analysis", None),
        ],
    },
    {
        "code": "difficulty",
        "name": "Difficulty",
        "selection_mode": TagDimension.SelectionMode.SINGLE,
        "is_required_for_publish": True,
        "display_order": 3,
        "values": [
            ("easy", "Easy", None),
            ("medium", "Medium", None),
            ("hard", "Hard", None),
        ],
    },
    {
        "code": "knowledge-area",
        "name": "Knowledge Area",
        "selection_mode": TagDimension.SelectionMode.MULTIPLE,
        "is_required_for_publish": False,
        "display_order": 4,
        "values": [
            ("core-theory", "Core Theory", None),
            ("applied-practice", "Applied Practice", None),
        ],
    },
    {
        "code": "skill",
        "name": "Skill",
        "selection_mode": TagDimension.SelectionMode.MULTIPLE,
        "is_required_for_publish": False,
        "display_order": 5,
        "values": [
            ("recall", "Recall", None),
            ("application", "Application", None),
            ("analysis", "Analysis", None),
        ],
    },
]


class Command(BaseCommand):
    help = "Idempotently seed neutral development taxonomy dimensions and values."

    @transaction.atomic
    def handle(self, *args, **options):
        dim_count = 0
        val_count = 0
        for d in NEUTRAL_TAXONOMY:
            dimension, created = TagDimension.objects.get_or_create(
                code=d["code"],
                defaults={
                    "name": d["name"],
                    "selection_mode": d["selection_mode"],
                    "is_required_for_publish": d["is_required_for_publish"],
                    "display_order": d["display_order"],
                },
            )
            if created:
                dim_count += 1

            created_values = {}
            for idx, (v_code, v_label, parent_code) in enumerate(d["values"]):
                parent_obj = created_values.get(parent_code) if parent_code else None
                val, v_created = TagValue.objects.get_or_create(
                    dimension=dimension,
                    code=v_code,
                    defaults={
                        "label": v_label,
                        "parent": parent_obj,
                        "display_order": idx + 1,
                    },
                )
                created_values[v_code] = val
                if v_created:
                    val_count += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded taxonomy ({dim_count} new dimensions, {val_count} new values)."
            )
        )
