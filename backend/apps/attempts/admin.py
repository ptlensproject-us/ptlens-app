from django.contrib import admin
from .models import (
    AssessmentAttempt,
    AttemptResponse,
    AttemptResponseRevision,
    AttemptSession,
    AttemptStateHistory,
)


@admin.register(AssessmentAttempt)
class AssessmentAttemptAdmin(admin.ModelAdmin):
    list_display = ("id", "candidate", "assessment_version", "attempt_number", "status", "started_at", "deadline_at")
    list_filter = ("status",)
    readonly_fields = ("created_at", "updated_at", "started_at", "submitted_at", "timed_out_at")


@admin.register(AttemptResponse)
class AttemptResponseAdmin(admin.ModelAdmin):
    list_display = ("attempt", "question_version", "is_flagged", "revision", "updated_at")
    list_filter = ("is_flagged",)


@admin.register(AttemptResponseRevision)
class AttemptResponseRevisionAdmin(admin.ModelAdmin):
    list_display = ("attempt", "question_version", "revision_number", "server_received_at")
    readonly_fields = [f.name for f in AttemptResponseRevision._meta.fields]


@admin.register(AttemptSession)
class AttemptSessionAdmin(admin.ModelAdmin):
    list_display = ("attempt", "session_id", "is_active", "last_heartbeat_at")


@admin.register(AttemptStateHistory)
class AttemptStateHistoryAdmin(admin.ModelAdmin):
    list_display = ("attempt", "from_status", "to_status", "created_at")
    readonly_fields = [f.name for f in AttemptStateHistory._meta.fields]
