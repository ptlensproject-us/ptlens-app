from rest_framework import serializers
from .models import QuestionTagMapping, TagDimension, TagValue


class TagValueSerializer(serializers.ModelSerializer):
    dimension_code = serializers.CharField(source="dimension.code", read_only=True)
    parent_label = serializers.CharField(source="parent.label", read_only=True, default=None)

    class Meta:
        model = TagValue
        fields = [
            "id",
            "dimension",
            "dimension_code",
            "code",
            "label",
            "description",
            "parent",
            "parent_label",
            "is_active",
            "display_order",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at", "dimension_code", "parent_label"]

    def validate(self, attrs):
        dimension = attrs.get("dimension") or getattr(self.instance, "dimension", None)
        parent = attrs.get("parent", getattr(self.instance, "parent", None))
        if parent and dimension and parent.dimension_id != dimension.id:
            raise serializers.ValidationError(
                {"parent": "Parent tag value must belong to the same dimension."}
            )
        if parent and self.instance and parent.id == self.instance.id:
            raise serializers.ValidationError(
                {"parent": "A tag value cannot be its own parent."}
            )
        return attrs


class TagDimensionSerializer(serializers.ModelSerializer):
    values = TagValueSerializer(many=True, read_only=True)
    value_count = serializers.SerializerMethodField()

    class Meta:
        model = TagDimension
        fields = [
            "id",
            "code",
            "name",
            "description",
            "selection_mode",
            "is_required_for_publish",
            "is_active",
            "display_order",
            "value_count",
            "values",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at", "value_count", "values"]

    def get_value_count(self, obj) -> int:
        return obj.values.count()


class QuestionTagMappingSerializer(serializers.ModelSerializer):
    dimension_id = serializers.UUIDField(source="tag_value.dimension_id", read_only=True)
    dimension_code = serializers.CharField(source="tag_value.dimension.code", read_only=True)
    dimension_name = serializers.CharField(source="tag_value.dimension.name", read_only=True)
    label = serializers.CharField(source="tag_value.label", read_only=True)
    code = serializers.CharField(source="tag_value.code", read_only=True)

    class Meta:
        model = QuestionTagMapping
        fields = [
            "id",
            "tag_value",
            "dimension_id",
            "dimension_code",
            "dimension_name",
            "code",
            "label",
            "created_at",
        ]
        read_only_fields = fields
