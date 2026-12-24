from rest_framework import serializers
from .models import Assessment, AssessmentItem, AssessmentVersion, ReportReleaseMode


class AssessmentItemSerializer(serializers.ModelSerializer):
    question_code = serializers.CharField(source="question.question_code", read_only=True)
    version_number = serializers.IntegerField(source="question_version.version_number", read_only=True)
    version_status = serializers.CharField(source="question_version.status", read_only=True)
    stem = serializers.CharField(source="question_version.stem", read_only=True)

    class Meta:
        model = AssessmentItem
        fields = [
            "id",
            "question",
            "question_code",
            "question_version",
            "version_number",
            "version_status",
            "stem",
            "display_order",
        ]


class AssessmentVersionSerializer(serializers.ModelSerializer):
    items = AssessmentItemSerializer(many=True, read_only=True)
    published_by_email = serializers.EmailField(source="published_by.email", read_only=True, default=None)

    class Meta:
        model = AssessmentVersion
        fields = [
            "id",
            "version_number",
            "title",
            "description",
            "instructions",
            "question_count",
            "duration_minutes",
            "permitted_attempts",
            "access_start",
            "access_end",
            "randomize_questions",
            "randomize_options",
            "report_release_mode",
            "status",
            "is_locked",
            "published_at",
            "published_by_email",
            "items",
            "created_at",
            "updated_at",
        ]


class AssessmentListSerializer(serializers.ModelSerializer):
    question_count = serializers.IntegerField(
        source="current_version.question_count", read_only=True, default=0
    )
    duration_minutes = serializers.IntegerField(
        source="current_version.duration_minutes", read_only=True, default=None
    )
    published_version_number = serializers.IntegerField(
        source="published_version.version_number", read_only=True, default=None
    )

    class Meta:
        model = Assessment
        fields = [
            "id",
            "code",
            "title",
            "description",
            "status",
            "latest_version_number",
            "published_version_number",
            "question_count",
            "duration_minutes",
            "created_at",
            "updated_at",
        ]


class AssessmentDetailSerializer(serializers.ModelSerializer):
    current_version = AssessmentVersionSerializer(read_only=True)
    published_version = AssessmentVersionSerializer(read_only=True)

    class Meta:
        model = Assessment
        fields = [
            "id",
            "code",
            "title",
            "description",
            "instructions",
            "status",
            "latest_version_number",
            "current_version",
            "published_version",
            "created_at",
            "updated_at",
        ]


class AssessmentWriteSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    instructions = serializers.CharField(required=False, allow_blank=True, default="")
    duration_minutes = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    permitted_attempts = serializers.IntegerField(min_value=1, default=1)
    access_start = serializers.DateTimeField(required=False, allow_null=True)
    access_end = serializers.DateTimeField(required=False, allow_null=True)
    randomize_questions = serializers.BooleanField(default=False)
    randomize_options = serializers.BooleanField(default=False)
    report_release_mode = serializers.ChoiceField(
        choices=ReportReleaseMode.choices, default=ReportReleaseMode.IMMEDIATE
    )
    question_version_ids = serializers.ListField(
        child=serializers.UUIDField(), required=False, default=list
    )
