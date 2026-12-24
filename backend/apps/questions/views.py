import csv
from django.db import transaction
from django.db.models import Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.services import record_audit_event
from apps.roles.permissions import (
    HasAnyRole,
    IsActiveNotSuspended,
    IsAdministrator,
    IsEditorialStaff,
)
from apps.roles.constants import ROLE_ADMINISTRATOR, ROLE_CONTENT_EDITOR, ROLE_REVIEWER
from .models import (
    Question,
    QuestionAsset,
    QuestionImportJob,
    QuestionReviewComment,
    QuestionStatus,
    QuestionVersion,
)
from .serializers import (
    QuestionAssetSerializer,
    QuestionDetailSerializer,
    QuestionImportJobSerializer,
    QuestionListSerializer,
    QuestionVersionSerializer,
    QuestionWriteSerializer,
    ReviewActionSerializer,
)
from .services import (
    apply_options_and_tags,
    create_questions_from_validated_rows,
    next_question_code,
    parse_import_file,
    validate_import_rows,
    validate_tag_selection_modes,
    validate_version_for_review,
)

ALLOWED_ASSET_TYPES = {"image/png", "image/jpeg", "image/webp", "application/pdf"}
MAX_ASSET_BYTES = 5 * 1024 * 1024


class IsAdminOrEditor(HasAnyRole):
    allowed_roles = {ROLE_ADMINISTRATOR, ROLE_CONTENT_EDITOR}
    message = "Administrator or Content Editor role is required."


class IsAdminOrReviewer(HasAnyRole):
    allowed_roles = {ROLE_ADMINISTRATOR, ROLE_REVIEWER}
    message = "Administrator or Reviewer role is required."


class QuestionPagination(PageNumberPagination):
    page_size = 20
    max_page_size = 100


class QuestionListCreateView(APIView):
    """List/search/filter questions (editorial staff) or create a new draft question."""

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated(), IsActiveNotSuspended(), IsEditorialStaff()]
        return [IsAuthenticated(), IsActiveNotSuspended(), IsAdminOrEditor()]

    @extend_schema(tags=["Question Bank"], summary="List and filter questions", responses={200: QuestionListSerializer(many=True)})
    def get(self, request):
        qs = (
            Question.objects.select_related("current_version", "published_version", "updated_by")
            .prefetch_related("current_version__tag_mappings__tag_value__dimension")
            .all()
        )
        q_status = request.query_params.get("status")
        if q_status:
            qs = qs.filter(status=q_status.upper())

        q_type = request.query_params.get("question_type")
        if q_type:
            qs = qs.filter(question_type=q_type.upper())

        difficulty = request.query_params.get("difficulty")
        if difficulty:
            qs = qs.filter(current_version__difficulty_label__iexact=difficulty)

        tag_value_id = request.query_params.get("tag_value")
        if tag_value_id:
            qs = qs.filter(current_version__tag_mappings__tag_value_id=tag_value_id).distinct()

        search = request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(question_code__icontains=search)
                | Q(current_version__stem__icontains=search)
                | Q(current_version__description__icontains=search)
            )

        ordering = request.query_params.get("ordering", "-updated_at")
        allowed_ordering = {"-updated_at", "updated_at", "question_code", "-question_code", "status", "created_at", "-created_at"}
        if ordering in allowed_ordering:
            qs = qs.order_by(ordering)

        paginator = QuestionPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(QuestionListSerializer(page, many=True).data)

    @extend_schema(tags=["Question Bank"], summary="Create a draft question", request=QuestionWriteSerializer, responses={201: QuestionDetailSerializer})
    @transaction.atomic
    def post(self, request):
        serializer = QuestionWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        tag_ids = [str(t) for t in data.get("tag_value_ids", [])]
        tag_errors = validate_tag_selection_modes(tag_ids)
        if tag_errors:
            return Response(
                {"error": {"code": "invalid_tags", "message": tag_errors[0], "details": {"tags": tag_errors}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        question = Question.objects.create(
            question_code=next_question_code(),
            question_type=data.get("question_type", "MCQ_SINGLE"),
            status=QuestionStatus.DRAFT,
            latest_version_number=1,
            created_by=request.user,
            updated_by=request.user,
        )
        version = QuestionVersion.objects.create(
            question=question,
            version_number=1,
            stem=data["stem"],
            description=data.get("description", ""),
            explanation=data.get("explanation", ""),
            reference_source=data.get("reference_source", ""),
            difficulty_label=data.get("difficulty_label", ""),
            status=QuestionStatus.DRAFT,
            created_by=request.user,
        )
        apply_options_and_tags(version, data.get("options", []), tag_ids, actor=request.user)
        question.current_version = version
        question.save(update_fields=["current_version"])

        record_audit_event(
            action="QUESTION_CREATED",
            entity_type="Question",
            entity_id=str(question.id),
            request=request,
            metadata={"question_code": question.question_code, "version": 1},
        )
        return Response(
            QuestionDetailSerializer(question).data,
            status=status.HTTP_201_CREATED,
        )


class EditorDashboardSummaryView(APIView):
    """Real PostgreSQL summary metrics, work queue, and activity for Content Editors."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]

    @extend_schema(
        tags=["Question Bank"],
        summary="Get Content Editor overview metrics, recent questions, work queue, and activity",
    )
    def get(self, request):
        from apps.audit.models import AuditLog

        total_questions = Question.objects.count()
        draft_questions = Question.objects.filter(status=QuestionStatus.DRAFT).count()
        in_review_questions = Question.objects.filter(status=QuestionStatus.REVIEW).count()
        approved_questions = Question.objects.filter(status=QuestionStatus.APPROVED).count()
        retired_questions = Question.objects.filter(status=QuestionStatus.RETIRED).count()

        # Drafts that have at least one reviewer rejection/return comment
        returned_ids = list(
            QuestionReviewComment.objects.filter(action__in=["REJECTED", "RETURNED", "REJECT"])
            .values_list("question_id", flat=True)
            .distinct()
        )
        returned_qs = (
            Question.objects.filter(id__in=returned_ids, status=QuestionStatus.DRAFT)
            .select_related("current_version")
            .prefetch_related("review_comments__author")
            .order_by("-updated_at")
        )
        returned_count = returned_qs.count()

        def _extract_subject(q) -> str:
            cv = q.current_version
            if not cv:
                return ""
            for tm in cv.tag_mappings.all():
                if tm.tag_value.dimension.code.lower() in {"subject", "domain", "category"}:
                    return tm.tag_value.label
            first = cv.tag_mappings.first()
            return first.tag_value.label if first else ""

        recent_qs = (
            Question.objects.select_related("current_version", "updated_by")
            .prefetch_related("current_version__tag_mappings__tag_value__dimension")
            .order_by("-updated_at")[:8]
        )
        recent_questions = []
        for q in recent_qs:
            cv = q.current_version
            stem = (cv.stem if cv else "") or ""
            recent_questions.append(
                {
                    "id": str(q.id),
                    "question_code": q.question_code,
                    "stem_preview": (stem[:110] + "...") if len(stem) > 110 else stem,
                    "subject": _extract_subject(q),
                    "difficulty_label": cv.difficulty_label if cv else "",
                    "status": q.status,
                    "version_number": cv.version_number if cv else q.latest_version_number,
                    "updated_at": q.updated_at.isoformat(),
                }
            )

        # Work queue: returned for revision, drafts awaiting completion, drafts missing tags
        work_queue = []
        for q in returned_qs[:5]:
            cv = q.current_version
            latest_comment = (
                q.review_comments.filter(action__in=["REJECTED", "RETURNED", "REJECT"])
                .order_by("-created_at")
                .first()
            )
            work_queue.append(
                {
                    "id": str(q.id),
                    "question_code": q.question_code,
                    "type": "RETURNED",
                    "title": ((cv.stem[:80] + "...") if cv and len(cv.stem) > 80 else (cv.stem if cv else q.question_code)),
                    "detail": latest_comment.comment if latest_comment else "Returned by reviewer for revision.",
                    "status": q.status,
                    "updated_at": q.updated_at.isoformat(),
                }
            )

        draft_qs = (
            Question.objects.filter(status=QuestionStatus.DRAFT)
            .exclude(id__in=returned_ids)
            .select_related("current_version")
            .prefetch_related("current_version__tag_mappings")
            .order_by("-updated_at")[:10]
        )
        for q in draft_qs:
            if len(work_queue) >= 8:
                break
            cv = q.current_version
            has_tags = cv.tag_mappings.exists() if cv else False
            work_queue.append(
                {
                    "id": str(q.id),
                    "question_code": q.question_code,
                    "type": "MISSING_TAGS" if not has_tags else "DRAFT",
                    "title": ((cv.stem[:80] + "...") if cv and len(cv.stem) > 80 else (cv.stem if cv else q.question_code)),
                    "detail": "Missing required taxonomy tags." if not has_tags else "Draft awaiting completion & submission.",
                    "status": q.status,
                    "updated_at": q.updated_at.isoformat(),
                }
            )

        # Content-only audit activity (never exposes admin user/role/payment logs)
        activity_qs = (
            AuditLog.objects.select_related("actor")
            .filter(entity_type__in=["Question", "QuestionVersion", "QuestionImportJob"])
            .order_by("-created_at")[:10]
        )
        recent_activity = [
            {
                "id": str(a.id),
                "action": a.action,
                "entity_type": a.entity_type,
                "entity_id": a.entity_id,
                "actor_email": a.actor.email if a.actor else None,
                "question_code": (a.metadata or {}).get("question_code", ""),
                "reason": a.reason or "",
                "created_at": a.created_at.isoformat(),
            }
            for a in activity_qs
        ]

        return Response(
            {
                "counts": {
                    "total_questions": total_questions,
                    "draft_questions": draft_questions,
                    "in_review_questions": in_review_questions,
                    "approved_questions": approved_questions,
                    "retired_questions": retired_questions,
                    "returned_for_revision": returned_count,
                },
                "content_progress": [
                    {"status": "DRAFT", "label": "Draft", "count": draft_questions},
                    {"status": "REVIEW", "label": "In Review", "count": in_review_questions},
                    {"status": "APPROVED", "label": "Approved", "count": approved_questions},
                    {"status": "RETIRED", "label": "Retired", "count": retired_questions},
                ],
                "recent_questions": recent_questions,
                "work_queue": work_queue,
                "recent_activity": recent_activity,
            }
        )


class QuestionDetailView(APIView):
    """Retrieve or edit a question. Editing a locked/approved question forks a new version."""

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated(), IsActiveNotSuspended(), IsEditorialStaff()]
        return [IsAuthenticated(), IsActiveNotSuspended(), IsAdminOrEditor()]

    @extend_schema(tags=["Question Bank"], summary="Get question detail", responses={200: QuestionDetailSerializer})
    def get(self, request, question_id):
        question = get_object_or_404(
            Question.objects.select_related("current_version", "published_version")
            .prefetch_related(
                "current_version__options",
                "current_version__tag_mappings__tag_value__dimension",
                "current_version__assets",
                "review_comments__author",
            ),
            id=question_id,
        )
        return Response(QuestionDetailSerializer(question).data)

    @extend_schema(tags=["Question Bank"], summary="Edit question (auto-versions if locked)", request=QuestionWriteSerializer, responses={200: QuestionDetailSerializer})
    @transaction.atomic
    def patch(self, request, question_id):
        question = get_object_or_404(Question.objects.select_related("current_version"), id=question_id)
        if question.status == QuestionStatus.RETIRED:
            return Response(
                {"error": {"code": "question_retired", "message": "Retired questions cannot be edited.", "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = QuestionWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        tag_ids = [str(t) for t in data["tag_value_ids"]] if "tag_value_ids" in data else None
        if tag_ids is not None:
            tag_errors = validate_tag_selection_modes(tag_ids)
            if tag_errors:
                return Response(
                    {"error": {"code": "invalid_tags", "message": tag_errors[0], "details": {"tags": tag_errors}}},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        current = question.current_version
        forked = False
        if current is None or current.is_locked or current.status in (QuestionStatus.APPROVED, QuestionStatus.REVIEW):
            new_ver_num = question.latest_version_number + 1
            version = QuestionVersion.objects.create(
                question=question,
                version_number=new_ver_num,
                stem=data.get("stem", current.stem if current else ""),
                description=data.get("description", current.description if current else ""),
                explanation=data.get("explanation", current.explanation if current else ""),
                reference_source=data.get("reference_source", current.reference_source if current else ""),
                difficulty_label=data.get("difficulty_label", current.difficulty_label if current else ""),
                status=QuestionStatus.DRAFT,
                is_locked=False,
                created_by=request.user,
            )
            # Copy previous options/tags if omitted
            prev_options = (
                [
                    {
                        "option_key": o.option_key,
                        "option_text": o.option_text,
                        "is_correct": o.is_correct,
                        "display_order": o.display_order,
                    }
                    for o in current.options.all()
                ]
                if current
                else []
            )
            prev_tags = [str(tm.tag_value_id) for tm in current.tag_mappings.all()] if current else []
            apply_options_and_tags(
                version,
                data.get("options", prev_options),
                tag_ids if tag_ids is not None else prev_tags,
                actor=request.user,
            )
            question.latest_version_number = new_ver_num
            question.current_version = version
            question.status = QuestionStatus.DRAFT
            forked = True
        else:
            version = current
            for field in ("stem", "description", "explanation", "reference_source", "difficulty_label"):
                if field in data:
                    setattr(version, field, data[field])
            version.save()
            apply_options_and_tags(version, data.get("options"), tag_ids, actor=request.user)

        if "question_type" in data:
            question.question_type = data["question_type"]
        question.updated_by = request.user
        question.save()

        record_audit_event(
            action="QUESTION_VERSION_CREATED" if forked else "QUESTION_UPDATED",
            entity_type="Question",
            entity_id=str(question.id),
            request=request,
            metadata={"question_code": question.question_code, "version": version.version_number, "forked": forked},
        )
        return Response(QuestionDetailSerializer(question).data)


class QuestionVersionListView(APIView):
    """Retrieve immutable version history for a question."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]

    @extend_schema(tags=["Question Bank"], summary="List question version history", responses={200: QuestionVersionSerializer(many=True)})
    def get(self, request, question_id):
        question = get_object_or_404(Question, id=question_id)
        versions = question.versions.prefetch_related("options", "tag_mappings__tag_value__dimension", "assets").all()
        return Response(QuestionVersionSerializer(versions, many=True).data)


class QuestionSubmitReviewView(APIView):
    """DRAFT -> REVIEW workflow transition with required field and tag validation."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrEditor]

    @extend_schema(tags=["Question Workflow"], summary="Submit draft question for review", request=ReviewActionSerializer)
    @transaction.atomic
    def post(self, request, question_id):
        question = get_object_or_404(Question.objects.select_related("current_version"), id=question_id)
        version = question.current_version
        if not version or version.status != QuestionStatus.DRAFT:
            return Response(
                {"error": {"code": "invalid_transition", "message": "Only DRAFT questions can be submitted for review.", "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        errors = validate_version_for_review(version)
        if errors:
            return Response(
                {"error": {"code": "validation_failed", "message": errors[0], "details": {"errors": errors}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = ReviewActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        version.status = QuestionStatus.REVIEW
        version.submitted_at = timezone.now()
        version.save(update_fields=["status", "submitted_at", "updated_at"])
        question.status = QuestionStatus.REVIEW
        question.updated_by = request.user
        question.save(update_fields=["status", "updated_by", "updated_at"])

        QuestionReviewComment.objects.create(
            question=question,
            question_version=version,
            author=request.user,
            action=QuestionReviewComment.Action.SUBMITTED,
            comment=serializer.validated_data.get("comment", ""),
        )
        record_audit_event(
            action="QUESTION_SUBMITTED_FOR_REVIEW",
            entity_type="Question",
            entity_id=str(question.id),
            request=request,
            metadata={"question_code": question.question_code, "version": version.version_number},
        )
        return Response(QuestionDetailSerializer(question).data)


class QuestionApproveView(APIView):
    """REVIEW -> APPROVED workflow transition. Locks the QuestionVersion permanently."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrReviewer]

    @extend_schema(tags=["Question Workflow"], summary="Approve question version", request=ReviewActionSerializer)
    @transaction.atomic
    def post(self, request, question_id):
        question = get_object_or_404(Question.objects.select_related("current_version"), id=question_id)
        version = question.current_version
        if not version or version.status != QuestionStatus.REVIEW:
            return Response(
                {"error": {"code": "invalid_transition", "message": "Only questions in REVIEW can be approved.", "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = ReviewActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        version.status = QuestionStatus.APPROVED
        version.is_locked = True
        version.reviewed_at = timezone.now()
        version.reviewed_by = request.user
        version.save(update_fields=["status", "is_locked", "reviewed_at", "reviewed_by", "updated_at"])

        question.status = QuestionStatus.APPROVED
        question.published_version = version
        question.updated_by = request.user
        question.save(update_fields=["status", "published_version", "updated_by", "updated_at"])

        QuestionReviewComment.objects.create(
            question=question,
            question_version=version,
            author=request.user,
            action=QuestionReviewComment.Action.APPROVED,
            comment=serializer.validated_data.get("comment", ""),
        )
        record_audit_event(
            action="QUESTION_APPROVED",
            entity_type="Question",
            entity_id=str(question.id),
            request=request,
            metadata={"question_code": question.question_code, "version": version.version_number},
        )
        return Response(QuestionDetailSerializer(question).data)


class QuestionRejectView(APIView):
    """REVIEW -> DRAFT rejection transition requiring feedback comment."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrReviewer]

    @extend_schema(tags=["Question Workflow"], summary="Reject question back to draft", request=ReviewActionSerializer)
    @transaction.atomic
    def post(self, request, question_id):
        question = get_object_or_404(Question.objects.select_related("current_version"), id=question_id)
        version = question.current_version
        if not version or version.status != QuestionStatus.REVIEW:
            return Response(
                {"error": {"code": "invalid_transition", "message": "Only questions in REVIEW can be rejected.", "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = ReviewActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        comment = serializer.validated_data.get("comment", "").strip()
        if not comment:
            return Response(
                {"error": {"code": "comment_required", "message": "A review comment is required when rejecting a question.", "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        version.status = QuestionStatus.DRAFT
        version.reviewed_at = timezone.now()
        version.reviewed_by = request.user
        version.save(update_fields=["status", "reviewed_at", "reviewed_by", "updated_at"])

        question.status = QuestionStatus.DRAFT
        question.updated_by = request.user
        question.save(update_fields=["status", "updated_by", "updated_at"])

        QuestionReviewComment.objects.create(
            question=question,
            question_version=version,
            author=request.user,
            action=QuestionReviewComment.Action.REJECTED,
            comment=comment,
        )
        record_audit_event(
            action="QUESTION_REJECTED",
            entity_type="Question",
            entity_id=str(question.id),
            request=request,
            reason=comment,
            metadata={"question_code": question.question_code, "version": version.version_number},
        )
        return Response(QuestionDetailSerializer(question).data)


class QuestionRetireView(APIView):
    """Retire/archive a question (Administrator only)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(tags=["Question Workflow"], summary="Retire question", request=ReviewActionSerializer)
    @transaction.atomic
    def post(self, request, question_id):
        question = get_object_or_404(Question.objects.select_related("current_version"), id=question_id)
        serializer = ReviewActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        question.status = QuestionStatus.RETIRED
        question.updated_by = request.user
        question.save(update_fields=["status", "updated_by", "updated_at"])
        if question.current_version:
            question.current_version.status = QuestionStatus.RETIRED
            question.current_version.is_locked = True
            question.current_version.save(update_fields=["status", "is_locked", "updated_at"])
            QuestionReviewComment.objects.create(
                question=question,
                question_version=question.current_version,
                author=request.user,
                action=QuestionReviewComment.Action.RETIRED,
                comment=serializer.validated_data.get("comment", ""),
            )

        record_audit_event(
            action="QUESTION_RETIRED",
            entity_type="Question",
            entity_id=str(question.id),
            request=request,
            reason=serializer.validated_data.get("comment", ""),
            metadata={"question_code": question.question_code},
        )
        return Response(QuestionDetailSerializer(question).data)


class QuestionAssetUploadView(APIView):
    """Validated file upload for question media attachments (<= 5MB, image/PDF only)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrEditor]

    @extend_schema(tags=["Question Bank"], summary="Upload media attachment for question")
    def post(self, request, question_id):
        question = get_object_or_404(Question.objects.select_related("current_version"), id=question_id)
        upload = request.FILES.get("file")
        if not upload:
            return Response(
                {"error": {"code": "missing_file", "message": "No file was uploaded.", "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if upload.content_type not in ALLOWED_ASSET_TYPES:
            return Response(
                {"error": {"code": "invalid_file_type", "message": "Only PNG, JPEG, WebP, and PDF files are allowed.", "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if upload.size > MAX_ASSET_BYTES:
            return Response(
                {"error": {"code": "file_too_large", "message": "Maximum file size is 5 MB.", "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        asset = QuestionAsset.objects.create(
            question_version=question.current_version,
            file=upload,
            original_filename=upload.name[:255],
            mime_type=upload.content_type,
            file_size=upload.size,
            uploaded_by=request.user,
        )
        return Response(QuestionAssetSerializer(asset).data, status=status.HTTP_201_CREATED)


class QuestionImportTemplateView(APIView):
    """Downloadable CSV template for bulk question imports."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrEditor]

    @extend_schema(tags=["Question Import/Export"], summary="Download CSV import template")
    def get(self, request):
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="ptlens_questions_template.csv"'
        writer = csv.writer(response)
        writer.writerow([
            "stem", "question_type", "option_a", "option_b", "option_c", "option_d",
            "correct_option", "explanation", "reference_source", "difficulty_label", "tags", "description"
        ])
        writer.writerow([
            "Sample question stem for template validation?",
            "MCQ_SINGLE",
            "First choice",
            "Second choice",
            "Third choice",
            "Fourth choice",
            "B",
            "Neutral rationale text.",
            "Standard Textbook Reference",
            "Medium",
            "anatomy,medium",
            "Optional contextual description.",
        ])
        return response


class QuestionImportPreviewView(APIView):
    """Preview and validate a CSV or XLSX question file without writing questions."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrEditor]

    @extend_schema(tags=["Question Import/Export"], summary="Preview CSV/XLSX import with validation")
    def post(self, request):
        upload = request.FILES.get("file")
        if not upload:
            return Response(
                {"error": {"code": "missing_file", "message": "Upload a .csv or .xlsx file.", "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            file_fmt, rows = parse_import_file(upload)
        except ValueError as exc:
            return Response(
                {"error": {"code": "invalid_format", "message": str(exc), "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        valid_rows, errors = validate_import_rows(rows)
        job = QuestionImportJob.objects.create(
            filename=upload.name[:255],
            file_format=file_fmt,
            total_rows=len(rows),
            valid_rows=len(valid_rows),
            error_count=len(errors),
            status=QuestionImportJob.Status.PREVIEW,
            errors=errors,
            created_by=request.user,
        )
        return Response({
            "job_id": str(job.id),
            "filename": job.filename,
            "file_format": file_fmt,
            "total_rows": len(rows),
            "valid_rows": len(valid_rows),
            "error_count": len(errors),
            "errors": errors,
            "preview": valid_rows[:20],
        })


class QuestionImportCommitView(APIView):
    """Transaction-safe commit of a CSV or XLSX question import (aborts if any row invalid)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrEditor]

    @extend_schema(tags=["Question Import/Export"], summary="Commit validated CSV/XLSX import")
    def post(self, request):
        upload = request.FILES.get("file")
        if not upload:
            return Response(
                {"error": {"code": "missing_file", "message": "Upload a .csv or .xlsx file.", "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            file_fmt, rows = parse_import_file(upload)
        except ValueError as exc:
            return Response(
                {"error": {"code": "invalid_format", "message": str(exc), "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        valid_rows, errors = validate_import_rows(rows)
        if errors:
            QuestionImportJob.objects.create(
                filename=upload.name[:255],
                file_format=file_fmt,
                total_rows=len(rows),
                valid_rows=len(valid_rows),
                imported_rows=0,
                error_count=len(errors),
                status=QuestionImportJob.Status.FAILED,
                errors=errors,
                created_by=request.user,
            )
            return Response(
                {
                    "error": {
                        "code": "import_validation_failed",
                        "message": "Import aborted because one or more rows are invalid.",
                        "details": {"errors": errors},
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        created = create_questions_from_validated_rows(valid_rows, actor=request.user)
        job = QuestionImportJob.objects.create(
            filename=upload.name[:255],
            file_format=file_fmt,
            total_rows=len(rows),
            valid_rows=len(valid_rows),
            imported_rows=len(created),
            error_count=0,
            status=QuestionImportJob.Status.COMPLETED,
            errors=[],
            created_by=request.user,
        )
        record_audit_event(
            action="QUESTIONS_BULK_IMPORTED",
            entity_type="QuestionImportJob",
            entity_id=str(job.id),
            request=request,
            metadata={"imported_rows": len(created), "filename": job.filename},
        )
        return Response(QuestionImportJobSerializer(job).data, status=status.HTTP_201_CREATED)


class QuestionImportHistoryView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrEditor]

    @extend_schema(tags=["Question Import/Export"], summary="List question import history")
    def get(self, request):
        jobs = QuestionImportJob.objects.select_related("created_by").all()[:50]
        return Response(QuestionImportJobSerializer(jobs, many=True).data)


class QuestionDuplicateView(APIView):
    """Duplicate an existing question into a new independent DRAFT question."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrEditor]

    @extend_schema(
        tags=["Question Bank"],
        summary="Duplicate question into a new draft",
        responses={201: QuestionDetailSerializer},
    )
    @transaction.atomic
    def post(self, request, question_id):
        source = get_object_or_404(
            Question.objects.select_related("current_version").prefetch_related(
                "current_version__options",
                "current_version__tag_mappings",
            ),
            id=question_id,
        )
        src_ver = source.current_version
        if not src_ver:
            return Response(
                {"error": {"code": "no_version", "message": "Source question has no version to duplicate.", "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        clone = Question.objects.create(
            question_code=next_question_code(),
            question_type=source.question_type,
            status=QuestionStatus.DRAFT,
            latest_version_number=1,
            created_by=request.user,
            updated_by=request.user,
        )
        clone_ver = QuestionVersion.objects.create(
            question=clone,
            version_number=1,
            stem=src_ver.stem,
            description=src_ver.description,
            explanation=src_ver.explanation,
            reference_source=src_ver.reference_source,
            difficulty_label=src_ver.difficulty_label,
            status=QuestionStatus.DRAFT,
            is_locked=False,
            created_by=request.user,
        )
        prev_options = [
            {
                "option_key": o.option_key,
                "option_text": o.option_text,
                "is_correct": o.is_correct,
                "display_order": o.display_order,
            }
            for o in src_ver.options.all()
        ]
        prev_tags = [str(tm.tag_value_id) for tm in src_ver.tag_mappings.all()]
        apply_options_and_tags(clone_ver, prev_options, prev_tags, actor=request.user)
        clone.current_version = clone_ver
        clone.save(update_fields=["current_version"])

        record_audit_event(
            action="QUESTION_DUPLICATED",
            entity_type="Question",
            entity_id=str(clone.id),
            request=request,
            metadata={"source_code": source.question_code, "new_code": clone.question_code},
        )
        return Response(QuestionDetailSerializer(clone).data, status=status.HTTP_201_CREATED)


class QuestionExportView(APIView):
    """Export questions as CSV (restricted to authorized editorial roles)."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]

    @extend_schema(tags=["Question Import/Export"], summary="Export questions as CSV")
    def get(self, request):
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="ptlens_questions_export.csv"'
        writer = csv.writer(response)
        writer.writerow([
            "question_code", "version", "status", "question_type", "stem",
            "difficulty_label", "options", "correct_options", "tags"
        ])
        qs = (
            Question.objects.select_related("current_version")
            .prefetch_related("current_version__options", "current_version__tag_mappings__tag_value")
            .all()
        )
        for q in qs:
            v = q.current_version
            if not v:
                continue
            opts = " | ".join(f"{o.option_key}: {o.option_text}" for o in v.options.all())
            correct = ",".join(o.option_key for o in v.options.all() if o.is_correct)
            tags = ",".join(tm.tag_value.code for tm in v.tag_mappings.all())
            writer.writerow([
                q.question_code, v.version_number, q.status, q.question_type,
                v.stem, v.difficulty_label, opts, correct, tags,
            ])
        return response
