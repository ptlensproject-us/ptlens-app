from django.contrib import admin
from .models import QuestionTagMapping, TagDimension, TagValue


@admin.register(TagDimension)
class TagDimensionAdmin(admin.ModelAdmin):
    list_display = ("code", "name", "selection_mode", "is_required_for_publish", "is_active")


@admin.register(TagValue)
class TagValueAdmin(admin.ModelAdmin):
    list_display = ("label", "code", "dimension", "parent", "is_active")
    list_filter = ("dimension", "is_active")


@admin.register(QuestionTagMapping)
class QuestionTagMappingAdmin(admin.ModelAdmin):
    list_display = ("question_version", "tag_value", "created_at")
