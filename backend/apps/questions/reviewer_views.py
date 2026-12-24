from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.services import record_audit_event
from apps.notifications.models import Notification
from apps.roles.permissions import IsActiveNotSuspended
from .models import Question, QuestionReviewComment, QuestionStatus
from .serializers import QuestionDetailSerializer
from .views import IsAdminOrReviewer


class ReviewerCommentSerializer(serializers.Serializer):
    comment = serializers.CharField(required=True, min_length=2, max_length=2000, trim_whitespace=True)


class ReviewerDecisionSerializer(serializers.Serializer):
    comment = serializers.CharField(required=False, allow_blank=True, default="", max_length=2000, trim_whitespace=True)


class ReviewerPagination(PageNumberPagination):
    page_size = 20
    max_page_size = 100


def _extract_subject(question: Question) -> str:
    cv = question.current_version
    if not cv:
        return ""
    for tm in cv.tag_mappings.all():
        if tm.tag_value.dimension.code.lower() in {"subject", "domain", "category"}:
            return tm.tag_value.label
    first = cv.tag_mappings.first()
    return first.tag_value.label if first else ""


def _serialize_review_item(q: Question) -> dict:
    cv = q.current_version
    stem = (cv.stem if cv else "") or ""
    creator = q.created_by
    creator_profile = getattr(creator, "profile", None) if creator else None
    creator_name = (
        (creator_profile.display_name if creator_profile else "")
        or (creator.email if creator else "—")
    )
    reviewer = cv.reviewed_by if cv else None
    reviewer_profile = getattr(reviewer, "profile", None) if reviewer else None
    reviewer_name = (
        (reviewer_profile.display_name if reviewer_profile else "")
        or (reviewer.email if reviewer else None)
    )
    return {
        "id": str(q.id),
        "question_code": q.question_code,
        "question_type": q.question_type,
        "stem_preview": (stem[:120] + "...") if len(stem) > 120 else stem,
        "subject": _extract_subject(q),
        "difficulty_label": cv.difficulty_label if cv else "",
        "version_number": cv.version_number if cv else q.latest_version_number,
        "status": q.status,
        "submitted_by": creator_name,
        "submitted_at": cv.submitted_at.isoformat() if cv and cv.submitted_at else q.updated_at.isoformat(),
        "reviewed_by": reviewer_name,
        "reviewed_at": cv.reviewed_at.isoformat() if cv and cv.reviewed_at else None,
        "updated_at": q.updated_at.isoformat(),
    }


def _notify_editor(question: Question, title: str, message: str) -> None:
    if not question.created_by_id:
        return
    try:
        Notification.objects.create(
            recipient_id=question.created_by_id,
            category=Notification.Category.QUESTION,
            title=title,
            message=message,
            link=f"/app/editor/questions/{question.id}",
        )
    except Exception:
        pass


class ReviewerDashboardView(APIView):
    """Real PostgreSQL summary metrics and recent activity for the Reviewer Dashboard."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrReviewer]

    @extend_schema(tags=["Reviewer Workspace"], summary="Get Reviewer dashboard summary metrics")
    def get(self, request):
        pending_count = Question.objects.filter(status=QuestionStatus.REVIEW).count()
        approved_count = Question.objects.filter(status=QuestionStatus.APPROVED).count()
        returned_ids = list(
            QuestionReviewComment.objects.filter(action=QuestionReviewComment.Action.REJECTED)
            .values_list("question_id", flat=True)
            .distinct()
        )
        returned_count = Question.objects.filter(id__in=returned_ids, status=QuestionStatus.DRAFT).count()
        my_approved = QuestionReviewComment.objects.filter(
            author=request.user, action=QuestionReviewComment.Action.APPROVED
        ).count()
        my_returned = QuestionReviewComment.objects.filter(
            author=request.user, action=QuestionReviewComment.Action.REJECTED
        ).count()

        pending_qs = (
            Question.objects.filter(status=QuestionStatus.REVIEW)
            .select_related("current_version", "current_version__reviewed_by", "created_by__profile")
            .prefetch_related("current_version__tag_mappings__tag_value__dimension")
            .order_by("-updated_at")[:6]
        )

        recent_decisions_qs = (
            QuestionReviewComment.objects.select_related("question", "question_version", "author")
            .filter(
                action__in=[
                    QuestionReviewComment.Action.APPROVED,
                    QuestionReviewComment.Action.REJECTED,
                ]
            )
            .order_by("-created_at")[:8]
        )

        return Response(
            {
                "counts": {
                    "pending_reviews": pending_count,
                    "approved_total": approved_count,
                    "returned_for_revision": returned_count,
                    "my_decisions": my_approved + my_returned,
                    "my_approved": my_approved,
                    "my_returned": my_returned,
                },
                "status_distribution": [
                    {"status": "REVIEW", "label": "Pending Review", "count": pending_count},
                    {"status": "APPROVED", "label": "Approved", "count": approved_count},
                    {"status": "RETURNED", "label": "Returned for Revision", "count": returned_count},
                ],
                "recently_submitted": [_serialize_review_item(q) for q in pending_qs],
                "recent_decisions": [
                    {
                        "id": str(c.id),
                        "question_id": str(c.question_id),
                        "question_code": c.question.question_code,
                        "version_number": c.question_version.version_number,
                        "action": c.action,
                        "comment": c.comment,
                        "reviewer_email": c.author.email if c.author else None,
                        "created_at": c.created_at.isoformat(),
                    }
                    for c in recent_decisions_qs
                ],
            }
        )


class ReviewerPendingListView(APIView):
    """Paginated, searchable list of questions awaiting editorial review."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrReviewer]

    @extend_schema(tags=["Reviewer Workspace"], summary="List pending submissions awaiting review")
    def get(self, request):
        qs = (
            Question.objects.filter(status=QuestionStatus.REVIEW)
            .select_related(
                "current_version",
                "current_version__reviewed_by",
                "created_by__profile",
            )
            .prefetch_related("current_version__tag_mappings__tag_value__dimension")
        )

        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(question_code__icontains=search)
                | Q(current_version__stem__icontains=search)
                | Q(created_by__email__icontains=search)
                | Q(created_by__profile__display_name__icontains=search)
            )

        difficulty = (request.query_params.get("difficulty") or "").strip()
        if difficulty:
            qs = qs.filter(current_version__difficulty_label__iexact=difficulty)

        ordering = (request.query_params.get("ordering") or "-updated_at").strip()
        allowed_orders = {
            "-updated_at": "-updated_at",
            "updated_at": "updated_at",
            "question_code": "question_code",
            "-question_code": "-question_code",
        }
        qs = qs.order_by(allowed_orders.get(ordering, "-updated_at"))

        paginator = ReviewerPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response([_serialize_review_item(q) for q in page])


class ReviewerMyReviewsView(APIView):
    """Questions decided or commented on by the authenticated reviewer."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrReviewer]

    @extend_schema(tags=["Reviewer Workspace"], summary="List authenticated reviewer's own decisions")
    def get(self, request):
        action_filter = (request.query_params.get("tab") or "ALL").strip().upper()
        qs = QuestionReviewComment.objects.select_related(
            "question", "question_version", "question__created_by__profile"
        ).filter(author=request.user)

        if action_filter == "APPROVED":
            qs = qs.filter(action=QuestionReviewComment.Action.APPROVED)
        elif action_filter == "RETURNED":
            qs = qs.filter(action=QuestionReviewComment.Action.REJECTED)
        else:
            qs = qs.filter(
                action__in=[
                    QuestionReviewComment.Action.APPROVED,
                    QuestionReviewComment.Action.REJECTED,
                ]
            )

        qs = qs.order_by("-created_at")[:100]
        results = [
            {
                "id": str(c.id),
                "question_id": str(c.question_id),
                "question_code": c.question.question_code,
                "version_number": c.question_version.version_number,
                "action": c.action,
                "comment": c.comment,
                "question_status": c.question.status,
                "created_at": c.created_at.isoformat(),
            }
            for c in qs
        ]
        return Response({"count": len(results), "results": results})


class ReviewerQuestionDetailView(APIView):
    """Inspect a complete submitted question version for review."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrReviewer]

    @extend_schema(tags=["Reviewer Workspace"], summary="Get question detail for review")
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


class ReviewerAddCommentView(APIView):
    """Persist a review comment without changing lifecycle status."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrReviewer]

    @extend_schema(tags=["Reviewer Workspace"], summary="Add review comment", request=ReviewerCommentSerializer)
    @transaction.atomic
    def post(self, request, question_id):
        question = get_object_or_404(Question.objects.select_related("current_version"), id=question_id)
        if not question.current_version:
            return Response(
                {"error": {"code": "no_version", "message": "Question has no active version.", "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = ReviewerCommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        entry = QuestionReviewComment.objects.create(
            question=question,
            question_version=question.current_version,
            author=request.user,
            action=QuestionReviewComment.Action.COMMENT,
            comment=serializer.validated_data["comment"],
        )
        return Response(
            {
                "id": str(entry.id),
                "action": entry.action,
                "comment": entry.comment,
                "version_number": question.current_version.version_number,
                "author_email": request.user.email,
                "created_at": entry.created_at.isoformat(),
            },
            status=status.HTTP_201_CREATED,
        )


class ReviewerApproveView(APIView):
    """Atomic REVIEW -> APPROVED transition with locking, audit, and editor notification."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrReviewer]

    @extend_schema(tags=["Reviewer Workspace"], summary="Approve submitted question", request=ReviewerDecisionSerializer)
    @transaction.atomic
    def post(self, request, question_id):
        question = get_object_or_404(
            Question.objects.select_for_update(of=("self",)).select_related("current_version"),
            id=question_id,
        )
        version = question.current_version
        if not version or version.status != QuestionStatus.REVIEW:
            return Response(
                {
                    "error": {
                        "code": "invalid_transition",
                        "message": "Only questions currently in REVIEW can be approved.",
                        "details": {},
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = ReviewerDecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        comment = serializer.validated_data.get("comment", "")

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
            comment=comment,
        )
        record_audit_event(
            action="QUESTION_APPROVED",
            entity_type="Question",
            entity_id=str(question.id),
            request=request,
            reason=comment,
            metadata={"question_code": question.question_code, "version": version.version_number},
        )
        _notify_editor(
            question,
            title=f"Question {question.question_code} approved",
            message=f"Version v{version.version_number} was approved by a reviewer.",
        )
        return Response(QuestionDetailSerializer(question).data)


class ReviewerReturnView(APIView):
    """Atomic REVIEW -> DRAFT return-for-revision transition requiring feedback."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrReviewer]

    @extend_schema(tags=["Reviewer Workspace"], summary="Return question for revision", request=ReviewerDecisionSerializer)
    @transaction.atomic
    def post(self, request, question_id):
        question = get_object_or_404(
            Question.objects.select_for_update(of=("self",)).select_related("current_version"),
            id=question_id,
        )
        version = question.current_version
        if not version or version.status != QuestionStatus.REVIEW:
            return Response(
                {
                    "error": {
                        "code": "invalid_transition",
                        "message": "Only questions currently in REVIEW can be returned for revision.",
                        "details": {},
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = ReviewerDecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        comment = serializer.validated_data.get("comment", "").strip()
        if not comment:
            return Response(
                {
                    "error": {
                        "code": "comment_required",
                        "message": "A revision comment is required when returning a question.",
                        "details": {},
                    }
                },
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
        _notify_editor(
            question,
            title=f"Revision requested for {question.question_code}",
            message=comment[:200],
        )
        return Response(QuestionDetailSerializer(question).data)


class ReviewerHistoryView(APIView):
    """Read-only chronological audit history of question review decisions."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrReviewer]

    @extend_schema(tags=["Reviewer Workspace"], summary="List read-only review decision history")
    def get(self, request):
        qs = QuestionReviewComment.objects.select_related(
            "question", "question_version", "author"
        ).filter(
            action__in=[
                QuestionReviewComment.Action.APPROVED,
                QuestionReviewComment.Action.REJECTED,
                QuestionReviewComment.Action.SUBMITTED,
            ]
        )

        decision = (request.query_params.get("decision") or "").strip().upper()
        if decision in {"APPROVED", "REJECTED", "SUBMITTED"}:
            qs = qs.filter(action=decision)

        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(question__question_code__icontains=search)
                | Q(comment__icontains=search)
                | Q(author__email__icontains=search)
            )

        qs = qs.order_by("-created_at")
        paginator = ReviewerPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(
            [
                {
                    "id": str(c.id),
                    "question_id": str(c.question_id),
                    "question_code": c.question.question_code,
                    "version_number": c.question_version.version_number,
                    "action": c.action,
                    "comment": c.comment,
                    "reviewer_email": c.author.email if c.author else None,
                    "created_at": c.created_at.isoformat(),
                }
                for c in page
            ]
        )


class ReviewerQueueView(APIView):
    """Read-only workload overview of pending submissions, returned, and approved items."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdminOrReviewer]

    @extend_schema(tags=["Reviewer Workspace"], summary="Get reviewer workload queue")
    def get(self, request):
        pending_qs = (
            Question.objects.filter(status=QuestionStatus.REVIEW)
            .select_related("current_version", "current_version__reviewed_by", "created_by__profile")
            .prefetch_related("current_version__tag_mappings__tag_value__dimension")
            .order_by("updated_at")[:50]
        )
        approved_qs = (
            Question.objects.filter(status=QuestionStatus.APPROVED)
            .select_related("current_version", "current_version__reviewed_by", "created_by__profile")
            .prefetch_related("current_version__tag_mappings__tag_value__dimension")
            .order_by("-updated_at")[:15]
        )
        return Response(
            {
                "pending": [_serialize_review_item(q) for q in pending_qs],
                "recently_approved": [_serialize_review_item(q) for q in approved_qs],
            }
        )
