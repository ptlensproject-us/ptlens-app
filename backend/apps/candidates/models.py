from django.conf import settings
from django.db import models

from apps.common.models import TimeStampedUUIDModel


class CandidateProfile(TimeStampedUUIDModel):
    """Candidate-specific foundation designed for progressive onboarding.

    All optional onboarding fields remain nullable so account registration
    never forces unnecessary personal information.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="candidate_profile",
    )
    target_exam_name = models.CharField(max_length=160, blank=True, default="")
    target_exam_date = models.DateField(null=True, blank=True)
    cohort_label = models.CharField(max_length=100, blank=True, default="")
    preferred_study_timezone = models.CharField(max_length=64, default="UTC")
    onboarding_completed = models.BooleanField(default=False)

    class Meta:
        db_table = "candidate_profiles"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"CandidateProfile({self.user_id})"
