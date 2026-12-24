from rest_framework import serializers
from .models import AssessmentEvent


class AssessmentEventCreateSerializer(serializers.ModelSerializer):
    """Validates incoming raw telemetry events without mutating the payload."""

    client_event_id = serializers.CharField(max_length=128, min_length=1)
    attempt_id = serializers.UUIDField(required=False, allow_null=True)
    question_id = serializers.UUIDField(required=False, allow_null=True)
    payload = serializers.JSONField(required=False, default=dict)
    sequence_number = serializers.IntegerField(min_value=1, required=False)

    class Meta:
        model = AssessmentEvent
        fields = [
            "client_event_id",
            "event_type",
            "attempt_id",
            "question_id",
            "client_timestamp",
            "sequence_number",
            "payload",
        ]

    def validate_client_event_id(self, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise serializers.ValidationError("client_event_id cannot be blank.")
        return stripped

    def validate_payload(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("payload must be a JSON object.")
        return value


class AssessmentEventSerializer(serializers.ModelSerializer):
    user_email = serializers.EmailField(source="user.email", read_only=True)

    class Meta:
        model = AssessmentEvent
        fields = [
            "id",
            "user",
            "user_email",
            "attempt_id",
            "event_type",
            "question_id",
            "payload",
            "client_event_id",
            "client_timestamp",
            "server_received_at",
            "sequence_number",
        ]
        read_only_fields = fields
