from django.contrib import admin
from .models import CandidateProfile


@admin.register(CandidateProfile)
class CandidateProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "target_exam_name", "target_exam_date", "onboarding_completed", "created_at")
    list_filter = ("onboarding_completed",)
    search_fields = ("user__email", "target_exam_name", "cohort_label")
