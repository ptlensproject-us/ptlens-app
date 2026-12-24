from django.contrib import admin
from .models import Assessment, AssessmentItem, AssessmentVersion

admin.site.register(Assessment)
admin.site.register(AssessmentVersion)
admin.site.register(AssessmentItem)
