from django.contrib.auth import get_user_model
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.models import AuditLog
from apps.audit.serializers import AuditLogSerializer
from apps.audit.services import record_audit_event
from apps.questions.models import Question, QuestionStatus, QuestionVersion
from apps.roles.constants import ROLE_CANDIDATE
from apps.roles.permissions import (
    IsActiveNotSuspended,
    IsAdministrator,
    IsEditorialStaff,
)
from .models import Assessment, AssessmentItem, AssessmentStatus, AssessmentVersion
from .serializers import (
    AssessmentDetailSerializer,
    AssessmentListSerializer,
    AssessmentVersionSerializer,
    AssessmentWriteSerializer,
)

User = get_user_model()


def _next_assessment_code() -> str:
    count = Assessment.objects.count() + 1
    while True:
        code = f"ASM-{count:04d}"
        if not Assessment.objects.filter(code=code).exists():
            return code
        count += 1


def _sync_items(version: AssessmentVersion, qv_ids: list[str]) -> list[str]:
    errors: list[str] = []
    if not qv_ids:
        version.items.all().delete()
        version.question_count = 0
        version.save(update_fields=["question_count", "updated_at"])
        return errors

    unique_ids = list(dict.fromkeys(str(i) for i in qv_ids))
    qvs = {
        str(qv.id): qv
        for qv in QuestionVersion.objects.select_related("question").filter(id__in=unique_ids)
    }
    seen_questions = set()
    items_to_create = []
    for idx, qv_id in enumerate(unique_ids):
        qv = qvs.get(qv_id)
        if not qv:
            errors.append(f"Question version '{qv_id}' does not exist.")
            continue
        if qv.status != QuestionStatus.APPROVED:
            errors.append(
                f"{qv.question.question_code} v{qv.version_number} is {qv.status}; only APPROVED versions may be added."
            )
            continue
        if qv.question_id in seen_questions:
            errors.append(f"Duplicate question {qv.question.question_code} selected.")
            continue
        seen_questions.add(qv.question_id)
        items_to_create.append((qv, idx + 1))

    if errors:
        return errors

    version.items.all().delete()
    for qv, order in items_to_create:
        AssessmentItem.objects.create(
            assessment_version=version,
            question=qv.question,
            question_version=qv,
            display_order=order,
        )
    version.question_count = len(items_to_create)
    version.save(update_fields=["question_count", "updated_at"])
    return []


class AssessmentListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated(), IsActiveNotSuspended(), IsEditorialStaff()]
        return [IsAuthenticated(), IsActiveNotSuspended(), IsAdministrator()]

    @extend_schema(tags=["Assessments"], summary="List assessments", responses={200: AssessmentListSerializer(many=True)})
    def get(self, request):
        qs = Assessment.objects.select_related("current_version", "published_version").all()
        status_filter = request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter.upper())
        return Response(AssessmentListSerializer(qs, many=True).data)

    @extend_schema(tags=["Assessments"], summary="Create draft assessment", request=AssessmentWriteSerializer, responses={201: AssessmentDetailSerializer})
    @transaction.atomic
    def post(self, request):
        serializer = AssessmentWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        assessment = Assessment.objects.create(
            code=_next_assessment_code(),
            title=data["title"],
            description=data.get("description", ""),
            instructions=data.get("instructions", ""),
            status=AssessmentStatus.DRAFT,
            latest_version_number=1,
            created_by=request.user,
            updated_by=request.user,
        )
        version = AssessmentVersion.objects.create(
            assessment=assessment,
            version_number=1,
            title=data["title"],
            description=data.get("description", ""),
            instructions=data.get("instructions", ""),
            duration_minutes=data.get("duration_minutes"),
            permitted_attempts=data.get("permitted_attempts", 1),
            access_start=data.get("access_start"),
            access_end=data.get("access_end"),
            randomize_questions=data.get("randomize_questions", False),
            randomize_options=data.get("randomize_options", False),
            report_release_mode=data.get("report_release_mode", "IMMEDIATE"),
            status=AssessmentStatus.DRAFT,
        )
        item_errors = _sync_items(version, data.get("question_version_ids", []))
        if item_errors:
            transaction.set_rollback(True)
            return Response(
                {"error": {"code": "invalid_items", "message": item_errors[0], "details": {"errors": item_errors}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        assessment.current_version = version
        assessment.save(update_fields=["current_version"])
        record_audit_event(
            action="ASSESSMENT_CREATED",
            entity_type="Assessment",
            entity_id=str(assessment.id),
            request=request,
            metadata={"code": assessment.code, "title": assessment.title},
        )
        return Response(AssessmentDetailSerializer(assessment).data, status=status.HTTP_201_CREATED)


class AssessmentDetailView(APIView):
    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated(), IsActiveNotSuspended(), IsEditorialStaff()]
        return [IsAuthenticated(), IsActiveNotSuspended(), IsAdministrator()]

    @extend_schema(tags=["Assessments"], summary="Get assessment detail", responses={200: AssessmentDetailSerializer})
    def get(self, request, assessment_id):
        assessment = get_object_or_404(
            Assessment.objects.select_related("current_version", "published_version").prefetch_related(
                "current_version__items__question",
                "current_version__items__question_version",
            ),
            id=assessment_id,
        )
        return Response(AssessmentDetailSerializer(assessment).data)

    @extend_schema(tags=["Assessments"], summary="Edit assessment (forks new version if published)", request=AssessmentWriteSerializer)
    @transaction.atomic
    def patch(self, request, assessment_id):
        assessment = get_object_or_404(Assessment.objects.select_related("current_version"), id=assessment_id)
        serializer = AssessmentWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        current = assessment.current_version
        forked = False
        if current is None or current.is_locked or current.status == AssessmentStatus.PUBLISHED:
            new_ver_num = assessment.latest_version_number + 1
            version = AssessmentVersion.objects.create(
                assessment=assessment,
                version_number=new_ver_num,
                title=data.get("title", current.title if current else assessment.title),
                description=data.get("description", current.description if current else assessment.description),
                instructions=data.get("instructions", current.instructions if current else assessment.instructions),
                duration_minutes=data.get("duration_minutes", current.duration_minutes if current else None),
                permitted_attempts=data.get("permitted_attempts", current.permitted_attempts if current else 1),
                access_start=data.get("access_start", current.access_start if current else None),
                access_end=data.get("access_end", current.access_end if current else None),
                randomize_questions=data.get("randomize_questions", current.randomize_questions if current else False),
                randomize_options=data.get("randomize_options", current.randomize_options if current else False),
                report_release_mode=data.get("report_release_mode", current.report_release_mode if current else "IMMEDIATE"),
                status=AssessmentStatus.DRAFT,
                is_locked=False,
            )
            prev_qvs = [str(it.question_version_id) for it in current.items.all()] if current else []
            item_errors = _sync_items(
                version,
                data.get("question_version_ids", prev_qvs),
            )
            assessment.latest_version_number = new_ver_num
            assessment.current_version = version
            assessment.status = AssessmentStatus.DRAFT
            forked = True
        else:
            version = current
            for f in (
                "title",
                "description",
                "instructions",
                "duration_minutes",
                "permitted_attempts",
                "access_start",
                "access_end",
                "randomize_questions",
                "randomize_options",
                "report_release_mode",
            ):
                if f in data:
                    setattr(version, f, data[f])
            version.save()
            item_errors = (
                _sync_items(version, data["question_version_ids"])
                if "question_version_ids" in data
                else []
            )

        if item_errors:
            transaction.set_rollback(True)
            return Response(
                {"error": {"code": "invalid_items", "message": item_errors[0], "details": {"errors": item_errors}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if "title" in data:
            assessment.title = data["title"]
        if "description" in data:
            assessment.description = data["description"]
        if "instructions" in data:
            assessment.instructions = data["instructions"]
        assessment.updated_by = request.user
        assessment.save()

        record_audit_event(
            action="ASSESSMENT_VERSION_CREATED" if forked else "ASSESSMENT_UPDATED",
            entity_type="Assessment",
            entity_id=str(assessment.id),
            request=request,
            metadata={"code": assessment.code, "version": version.version_number, "forked": forked},
        )
        return Response(AssessmentDetailSerializer(assessment).data)


class AssessmentPublishView(APIView):
    """Publish and permanently lock an AssessmentVersion containing APPROVED QuestionVersions."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(tags=["Assessments"], summary="Publish assessment version (immutable)")
    @transaction.atomic
    def post(self, request, assessment_id):
        assessment = get_object_or_404(Assessment.objects.select_related("current_version"), id=assessment_id)
        version = assessment.current_version
        if not version or version.status != AssessmentStatus.DRAFT:
            return Response(
                {"error": {"code": "invalid_transition", "message": "Only DRAFT assessment versions can be published.", "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        items = list(version.items.select_related("question", "question_version").all())
        if not items:
            return Response(
                {"error": {"code": "empty_assessment", "message": "Select at least one approved question before publishing.", "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        unapproved = [
            f"{it.question.question_code} v{it.question_version.version_number}"
            for it in items
            if it.question_version.status != QuestionStatus.APPROVED
        ]
        if unapproved:
            return Response(
                {"error": {"code": "unapproved_questions", "message": "All questions must be APPROVED before publishing.", "details": {"questions": unapproved}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        version.status = AssessmentStatus.PUBLISHED
        version.is_locked = True
        version.published_at = timezone.now()
        version.published_by = request.user
        version.question_count = len(items)
        version.save(update_fields=["status", "is_locked", "published_at", "published_by", "question_count", "updated_at"])

        assessment.status = AssessmentStatus.PUBLISHED
        assessment.published_version = version
        assessment.updated_by = request.user
        assessment.save(update_fields=["status", "published_version", "updated_by", "updated_at"])

        record_audit_event(
            action="ASSESSMENT_PUBLISHED",
            entity_type="Assessment",
            entity_id=str(assessment.id),
            request=request,
            metadata={"code": assessment.code, "version": version.version_number, "question_count": len(items)},
        )
        return Response(AssessmentDetailSerializer(assessment).data)


class AssessmentVersionListView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]

    @extend_schema(tags=["Assessments"], summary="List assessment versions", responses={200: AssessmentVersionSerializer(many=True)})
    def get(self, request, assessment_id):
        assessment = get_object_or_404(Assessment, id=assessment_id)
        versions = assessment.versions.prefetch_related("items__question", "items__question_version").all()
        return Response(AssessmentVersionSerializer(versions, many=True).data)


class AssessmentPreviewView(APIView):
    """Sanitized candidate-facing preview and validation summary (no answer keys exposed)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]

    @extend_schema(
        tags=["Assessments"],
        summary="Preview assessment without exposing answer keys",
    )
    def get(self, request, assessment_id):
        assessment = get_object_or_404(
            Assessment.objects.select_related("current_version", "published_version").prefetch_related(
                "current_version__items__question",
                "current_version__items__question_version__options",
            ),
            id=assessment_id,
        )
        version = assessment.current_version
        if not version:
            return Response(
                {
                    "assessment_id": str(assessment.id),
                    "code": assessment.code,
                    "title": assessment.title,
                    "ready_to_publish": False,
                    "warnings": ["Assessment has no version configured."],
                    "items": [],
                }
            )

        warnings = []
        preview_items = []
        items = list(version.items.all())
        if not items:
            warnings.append("Assessment has no questions selected.")
        if version.duration_minutes is not None and version.duration_minutes <= 0:
            warnings.append("Duration must be a positive number of minutes.")
        if version.permitted_attempts < 1:
            warnings.append("Permitted attempts must be at least 1.")

        for it in items:
            qv = it.question_version
            if qv.status != QuestionStatus.APPROVED:
                warnings.append(
                    f"{it.question.question_code} v{qv.version_number} is {qv.status} (must be APPROVED)."
                )
            preview_items.append(
                {
                    "display_order": it.display_order,
                    "question_code": it.question.question_code,
                    "version_number": qv.version_number,
                    "question_type": it.question.question_type,
                    "stem": qv.stem,
                    # Intentionally omit is_correct to protect answer keys!
                    "options": [
                        {
                            "option_key": o.option_key,
                            "option_text": o.option_text,
                        }
                        for o in qv.options.all()
                    ],
                }
            )

        return Response(
            {
                "assessment_id": str(assessment.id),
                "code": assessment.code,
                "version_number": version.version_number,
                "status": version.status,
                "is_locked": version.is_locked,
                "title": version.title,
                "description": version.description,
                "instructions": version.instructions,
                "duration_minutes": version.duration_minutes,
                "permitted_attempts": version.permitted_attempts,
                "randomize_questions": version.randomize_questions,
                "randomize_options": version.randomize_options,
                "question_count": len(preview_items),
                "ready_to_publish": len(warnings) == 0 and version.status == AssessmentStatus.DRAFT,
                "warnings": warnings,
                "items": preview_items,
            }
        )


class AdminDashboardStatsView(APIView):
    """Real database-backed operational overview metrics for Admin/Editorial roles."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]

    @extend_schema(tags=["Admin Dashboard"], summary="Get real-time dashboard statistics")
    def get(self, request):
        total_candidates = User.objects.filter(user_roles__role__code=ROLE_CANDIDATE).distinct().count()
        total_questions = Question.objects.count()
        draft_questions = Question.objects.filter(status=QuestionStatus.DRAFT).count()
        review_questions = Question.objects.filter(status=QuestionStatus.REVIEW).count()
        approved_questions = Question.objects.filter(status=QuestionStatus.APPROVED).count()
        retired_questions = Question.objects.filter(status=QuestionStatus.RETIRED).count()
        total_assessments = Assessment.objects.count()
        published_assessments = Assessment.objects.filter(status=AssessmentStatus.PUBLISHED).count()

        recent_logs = AuditLog.objects.select_related("actor").all()[:10]
        return Response({
            "total_candidates": total_candidates,
            "questions": {
                "total": total_questions,
                "draft": draft_questions,
                "review": review_questions,
                "approved": approved_questions,
                "retired": retired_questions,
            },
            "assessments": {
                "total": total_assessments,
                "published": published_assessments,
            },
            "recent_activity": AuditLogSerializer(recent_logs, many=True).data,
        })
