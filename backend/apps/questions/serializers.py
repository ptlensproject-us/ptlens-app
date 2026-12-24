from rest_framework import serializers
from apps.taxonomy.serializers import QuestionTagMappingSerializer
from .models import (
    Question,
    QuestionAsset,
    QuestionImportJob,
    QuestionOption,
    QuestionReviewComment,
    QuestionType,
    QuestionVersion,
)


class QuestionOptionInputSerializer(serializers.Serializer):
    option_key = serializers.CharField(max_length=8)
    option_text = serializers.CharField()
    is_correct = serializers.BooleanField(default=False)
    display_order = serializers.IntegerField(min_value=0, required=False)


class QuestionOptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = QuestionOption
        fields = ["id", "option_key", "option_text", "is_correct", "display_order"]


class QuestionAssetSerializer(serializers.ModelSerializer):
    class Meta:
        model = QuestionAsset
        fields = ["id", "original_filename", "mime_type", "file_size", "created_at"]
        read_only_fields = fields


class QuestionReviewCommentSerializer(serializers.ModelSerializer):
    author_email = serializers.EmailField(source="author.email", read_only=True, default=None)
    version_number = serializers.IntegerField(source="question_version.version_number", read_only=True)

    class Meta:
        model = QuestionReviewComment
        fields = ["id", "version_number", "author_email", "action", "comment", "created_at"]
        read_only_fields = fields


class QuestionVersionSerializer(serializers.ModelSerializer):
    options = QuestionOptionSerializer(many=True, read_only=True)
    tags = QuestionTagMappingSerializer(source="tag_mappings", many=True, read_only=True)
    assets = QuestionAssetSerializer(many=True, read_only=True)
    created_by_email = serializers.EmailField(source="created_by.email", read_only=True, default=None)
    reviewed_by_email = serializers.EmailField(source="reviewed_by.email", read_only=True, default=None)

    class Meta:
        model = QuestionVersion
        fields = [
            "id",
            "version_number",
            "stem",
            "description",
            "explanation",
            "reference_source",
            "difficulty_label",
            "status",
            "is_locked",
            "options",
            "tags",
            "assets",
            "created_by_email",
            "reviewed_by_email",
            "submitted_at",
            "reviewed_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class QuestionListSerializer(serializers.ModelSerializer):
    stem_preview = serializers.SerializerMethodField()
    difficulty_label = serializers.CharField(
        source="current_version.difficulty_label", read_only=True, default=""
    )
    current_version_number = serializers.IntegerField(
        source="current_version.version_number", read_only=True, default=1
    )
    current_version_id = serializers.UUIDField(
        source="current_version.id", read_only=True, default=None
    )
    published_version_id = serializers.UUIDField(
        source="published_version.id", read_only=True, default=None
    )
    published_version_number = serializers.IntegerField(
        source="published_version.version_number", read_only=True, default=None
    )
    tags = serializers.SerializerMethodField()
    updated_by_email = serializers.EmailField(source="updated_by.email", read_only=True, default=None)

    class Meta:
        model = Question
        fields = [
            "id",
            "question_code",
            "question_type",
            "status",
            "latest_version_number",
            "current_version_id",
            "current_version_number",
            "published_version_id",
            "published_version_number",
            "stem_preview",
            "difficulty_label",
            "tags",
            "updated_by_email",
            "created_at",
            "updated_at",
        ]

    def get_stem_preview(self, obj) -> str:
        stem = obj.current_version.stem if obj.current_version else ""
        return stem[:140] + ("..." if len(stem) > 140 else "")

    def get_tags(self, obj) -> list[dict]:
        if not obj.current_version:
            return []
        return [
            {
                "id": str(tm.tag_value_id),
                "dimension_code": tm.tag_value.dimension.code,
                "label": tm.tag_value.label,
            }
            for tm in obj.current_version.tag_mappings.select_related("tag_value__dimension").all()
        ]


class QuestionDetailSerializer(serializers.ModelSerializer):
    current_version = QuestionVersionSerializer(read_only=True)
    published_version = QuestionVersionSerializer(read_only=True)
    review_comments = QuestionReviewCommentSerializer(many=True, read_only=True)
    created_by_email = serializers.EmailField(source="created_by.email", read_only=True, default=None)
    updated_by_email = serializers.EmailField(source="updated_by.email", read_only=True, default=None)

    class Meta:
        model = Question
        fields = [
            "id",
            "question_code",
            "question_type",
            "status",
            "latest_version_number",
            "current_version",
            "published_version",
            "review_comments",
            "created_by_email",
            "updated_by_email",
            "created_at",
            "updated_at",
        ]


class QuestionWriteSerializer(serializers.Serializer):
    question_type = serializers.ChoiceField(choices=QuestionType.choices, required=False, default=QuestionType.MCQ_SINGLE)
    stem = serializers.CharField(min_length=3)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    explanation = serializers.CharField(required=False, allow_blank=True, default="")
    reference_source = serializers.CharField(required=False, allow_blank=True, default="")
    difficulty_label = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    options = QuestionOptionInputSerializer(many=True, required=False)
    tag_value_ids = serializers.ListField(child=serializers.UUIDField(), required=False)


class ReviewActionSerializer(serializers.Serializer):
    comment = serializers.CharField(required=False, allow_blank=True, default="")


class QuestionImportJobSerializer(serializers.ModelSerializer):
    created_by_email = serializers.EmailField(source="created_by.email", read_only=True, default=None)

    class Meta:
        model = QuestionImportJob
        fields = [
            "id",
            "filename",
            "file_format",
            "total_rows",
            "valid_rows",
            "imported_rows",
            "error_count",
            "status",
            "errors",
            "created_by_email",
            "created_at",
        ]
