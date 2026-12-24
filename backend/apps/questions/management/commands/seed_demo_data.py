from django.core.management import call_command
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Run all idempotent PTLens demo seeding commands in sequence."

    def add_arguments(self, parser):
        parser.add_argument(
            "--allow-non-debug",
            action="store_true",
            help="Explicitly allow running when DEBUG is False (e.g., staging).",
        )

    def handle(self, *args, **options):
        allow = options["allow_non_debug"]
        call_command("seed_demo_taxonomy", allow_non_debug=allow)
        call_command("seed_demo_questions", allow_non_debug=allow)
        call_command("seed_demo_candidates", allow_non_debug=allow)
        call_command("seed_demo_assessments", allow_non_debug=allow)
        self.stdout.write(self.style.SUCCESS("PTLens demo assessment foundation seeding complete."))
