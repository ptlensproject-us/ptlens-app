from django.contrib import admin
from .models import AssessmentEvent


@admin.register(AssessmentEvent)
class AssessmentEventAdmin(admin.ModelAdmin):
    list_display = (
        "server_received_at",
        "event_type",
        "sequence_number",
        "client_event_id",
        "user",
        "attempt_id",
    )
    list_filter = ("event_type",)
    search_fields = ("client_event_id", "user__email", "attempt_id", "question_id")
    readonly_fields = (
        "id",
        "user",
        "attempt_id",
        "event_type",
        "question_id",
        "payload",
        "client_event_id",
        "client_timestamp",
        "server_received_at",
        "sequence_number",
    )

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
