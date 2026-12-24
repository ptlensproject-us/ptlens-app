import csv
import io
from django.db import transaction
from django.http import HttpResponse
from drf_spectacular.utils import extend_schema
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.services import record_audit_event
from apps.roles.permissions import (
    IsActiveNotSuspended,
    IsAdministrator,
    IsEditorialStaff,
)
from .models import TagDimension, TagValue
from .serializers import TagDimensionSerializer, TagValueSerializer


@extend_schema(tags=["Taxonomy"])
class TagDimensionListCreateView(generics.ListCreateAPIView):
    serializer_class = TagDimensionSerializer

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated(), IsActiveNotSuspended(), IsEditorialStaff()]
        return [IsAuthenticated(), IsActiveNotSuspended(), IsAdministrator()]

    def get_queryset(self):
        qs = TagDimension.objects.prefetch_related("values").all()
        active = self.request.query_params.get("is_active")
        if active is not None:
            qs = qs.filter(is_active=active.lower() == "true")
        return qs

    def perform_create(self, serializer):
        dim = serializer.save()
        record_audit_event(
            action="TAG_DIMENSION_CREATED",
            entity_type="TagDimension",
            entity_id=str(dim.id),
            request=self.request,
            metadata={"code": dim.code, "name": dim.name},
        )


@extend_schema(tags=["Taxonomy"])
class TagDimensionDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = TagDimensionSerializer
    queryset = TagDimension.objects.prefetch_related("values").all()

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated(), IsActiveNotSuspended(), IsEditorialStaff()]
        return [IsAuthenticated(), IsActiveNotSuspended(), IsAdministrator()]

    def perform_update(self, serializer):
        dim = serializer.save()
        record_audit_event(
            action="TAG_DIMENSION_UPDATED",
            entity_type="TagDimension",
            entity_id=str(dim.id),
            request=self.request,
            metadata={"code": dim.code, "is_active": dim.is_active},
        )


@extend_schema(tags=["Taxonomy"])
class TagValueListCreateView(generics.ListCreateAPIView):
    serializer_class = TagValueSerializer

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated(), IsActiveNotSuspended(), IsEditorialStaff()]
        return [IsAuthenticated(), IsActiveNotSuspended(), IsAdministrator()]

    def get_queryset(self):
        qs = TagValue.objects.select_related("dimension", "parent").all()
        dimension_id = self.request.query_params.get("dimension")
        if dimension_id:
            qs = qs.filter(dimension_id=dimension_id)
        dimension_code = self.request.query_params.get("dimension_code")
        if dimension_code:
            qs = qs.filter(dimension__code=dimension_code)
        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(label__icontains=search)
        return qs

    def perform_create(self, serializer):
        val = serializer.save()
        record_audit_event(
            action="TAG_VALUE_CREATED",
            entity_type="TagValue",
            entity_id=str(val.id),
            request=self.request,
            metadata={"dimension": val.dimension.code, "code": val.code, "label": val.label},
        )


@extend_schema(tags=["Taxonomy"])
class TagValueDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = TagValueSerializer
    queryset = TagValue.objects.select_related("dimension", "parent").all()

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated(), IsActiveNotSuspended(), IsEditorialStaff()]
        return [IsAuthenticated(), IsActiveNotSuspended(), IsAdministrator()]

    def perform_update(self, serializer):
        val = serializer.save()
        record_audit_event(
            action="TAG_VALUE_UPDATED",
            entity_type="TagValue",
            entity_id=str(val.id),
            request=self.request,
            metadata={"code": val.code, "is_active": val.is_active},
        )


class TagValueExportView(APIView):
    """Export all taxonomy dimensions and values as CSV."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]

    @extend_schema(tags=["Taxonomy"], summary="Export taxonomy values as CSV")
    def get(self, request):
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="ptlens_taxonomy.csv"'
        writer = csv.writer(response)
        writer.writerow(["dimension_code", "code", "label", "parent_code", "is_active", "description"])
        for v in TagValue.objects.select_related("dimension", "parent").all():
            writer.writerow([
                v.dimension.code,
                v.code,
                v.label,
                v.parent.code if v.parent else "",
                v.is_active,
                v.description,
            ])
        return response


class TagValueImportView(APIView):
    """Transaction-safe CSV import for tag values (Administrator only)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(tags=["Taxonomy"], summary="Import taxonomy values from CSV")
    @transaction.atomic
    def post(self, request):
        upload = request.FILES.get("file")
        if not upload:
            return Response(
                {"error": {"code": "missing_file", "message": "CSV file is required.", "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        decoded = upload.read().decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(decoded))
        errors = []
        created_count = 0

        for row_idx, row in enumerate(reader, start=2):
            dim_code = (row.get("dimension_code") or "").strip()
            code = (row.get("code") or "").strip()
            label = (row.get("label") or "").strip()
            if not dim_code or not code or not label:
                errors.append({"row": row_idx, "message": "dimension_code, code, and label are required."})
                continue
            dim = TagDimension.objects.filter(code=dim_code).first()
            if not dim:
                errors.append({"row": row_idx, "message": f"Unknown dimension_code '{dim_code}'."})
                continue
            parent_code = (row.get("parent_code") or "").strip()
            parent = TagValue.objects.filter(dimension=dim, code=parent_code).first() if parent_code else None
            _, created = TagValue.objects.update_or_create(
                dimension=dim,
                code=code,
                defaults={
                    "label": label,
                    "parent": parent,
                    "description": (row.get("description") or "").strip(),
                    "is_active": str(row.get("is_active", "true")).lower() != "false",
                },
            )
            if created:
                created_count += 1

        if errors:
            transaction.set_rollback(True)
            return Response(
                {"error": {"code": "import_validation_failed", "message": "Import aborted due to row errors.", "details": {"errors": errors}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        record_audit_event(
            action="TAXONOMY_IMPORTED",
            entity_type="TagValue",
            request=request,
            metadata={"created_count": created_count},
        )
        return Response({"created": created_count}, status=status.HTTP_201_CREATED)
