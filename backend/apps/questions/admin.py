from django.contrib import admin
from .models import (
    Question,
    QuestionAsset,
    QuestionImportJob,
    QuestionOption,
    QuestionReviewComment,
    QuestionVersion,
)

admin.site.register(Question)
admin.site.register(QuestionVersion)
admin.site.register(QuestionOption)
admin.site.register(QuestionAsset)
admin.site.register(QuestionReviewComment)
admin.site.register(QuestionImportJob)
