from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.assessments.models import ReportReleaseMode
from apps.attempts.models import AssessmentAttempt, AttemptStatus
from apps.audit.services import record_audit_event
from apps.roles.permissions import (
    IsActiveNotSuspended,
    IsAdministrator,
    IsEditorialStaff,
)
from .models import (
    DiagnosticConfigurationVersion,
    DiagnosticExecution,
    FeatureCalculation,
    ScoringCalculation,
)
from .services import (
    build_report_data_contract,
    compute_derived_features,
    run_diagnostic_processing,
    score_attempt,
)


def _serialize_scoring(sc: ScoringCalculation) -> dict:
    return {
        "id": str(sc.id),
        "attempt_id": str(sc.attempt_id),
        "candidate_email": sc.attempt.candidate.email,
        "assessment_code": sc.attempt.assessment.code,
        "assessment_title": sc.assessment_version.title,
        "version_code": f"{sc.calculation_version.code}@{sc.calculation_version.version_number}",
        "status": sc.status,
        "is_latest": sc.is_latest,
        "raw_score": str(sc.raw_score),
        "max_score": str(sc.max_score),
        "display_percentage": str(sc.display_percentage),
        "correct_count": sc.correct_count,
        "incorrect_count": sc.incorrect_count,
        "unanswered_count": sc.unanswered_count,
        "previous_calculation_id": str(sc.previous_calculation_id) if sc.previous_calculation_id else None,
        "reason": sc.reason,
        "calculated_at": sc.calculated_at.isoformat() if sc.calculated_at else None,
    }


class AdminScoringListView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]

    @extend_schema(tags=["Scoring"], summary="List scoring calculations and pending attempts")
    def get(self, request):
        calcs = (
            ScoringCalculation.objects.select_related(
                "attempt__candidate",
                "attempt__assessment",
                "assessment_version",
                "calculation_version",
            )
            .filter(is_latest=True)
            .order_by("-created_at")[:50]
        )
        pending_attempts = (
            AssessmentAttempt.objects.filter(
                status__in=(AttemptStatus.SUBMITTED, AttemptStatus.TIMED_OUT)
            )
            .exclude(scoring_calculations__is_latest=True, scoring_calculations__status="COMPLETED")
            .count()
        )
        return Response(
            {
                "pending_count": pending_attempts,
                "results": [_serialize_scoring(c) for c in calcs],
            }
        )


class AdminAttemptScoringDetailView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]

    @extend_schema(tags=["Scoring"], summary="Get scoring details and history for an attempt")
    def get(self, request, attempt_id):
        attempt = get_object_or_404(AssessmentAttempt, id=attempt_id)
        calcs = list(
            attempt.scoring_calculations.select_related(
                "attempt__candidate",
                "attempt__assessment",
                "assessment_version",
                "calculation_version",
            ).order_by("-created_at")
        )
        return Response(
            {
                "attempt_id": str(attempt.id),
                "status": attempt.status,
                "calculations": [_serialize_scoring(c) for c in calcs],
            }
        )


class AdminAttemptRecalculateView(APIView):
    """Audited recalculation preserving all prior ScoringCalculation records."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(tags=["Scoring"], summary="Recalculate scoring for a finalized attempt (Admin only)")
    def post(self, request, attempt_id):
        attempt = get_object_or_404(AssessmentAttempt, id=attempt_id)
        reason = str(request.data.get("reason") or "Manual administrator recalculation").strip()
        try:
            sc = score_attempt(attempt, force_recalculate=True, reason=reason, actor=request.user)
            compute_derived_features(attempt, scoring_calc=sc, force_recalculate=True)
        except ValueError as exc:
            return Response(
                {"error": {"code": "cannot_score", "message": str(exc), "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        record_audit_event(
            action="ATTEMPT_SCORE_RECALCULATED",
            entity_type="AssessmentAttempt",
            entity_id=str(attempt.id),
            request=request,
            reason=reason,
            metadata={"scoring_id": str(sc.id), "raw_score": str(sc.raw_score)},
        )
        return Response(_serialize_scoring(sc), status=status.HTTP_201_CREATED)


class AdminAttemptAnalyticsView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]

    @extend_schema(tags=["Scoring"], summary="Get full report data contract for an attempt (Admin)")
    def get(self, request, attempt_id):
        attempt = get_object_or_404(AssessmentAttempt, id=attempt_id)
        return Response(build_report_data_contract(attempt, include_item_status=True))


class AdminAttemptDimensionsView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]

    @extend_schema(tags=["Scoring"], summary="Get multidimensional taxonomy breakdowns")
    def get(self, request, attempt_id):
        attempt = get_object_or_404(AssessmentAttempt, id=attempt_id)
        sc = attempt.scoring_calculations.filter(is_latest=True, status="COMPLETED").first()
        if not sc:
            return Response({"available": False, "dimensions": []})
        rows = [
            {
                "dimension_code": r.dimension.code,
                "dimension_name": r.dimension.name,
                "tag_code": r.tag_value.code,
                "tag_label": r.tag_value.label,
                "total_questions": r.total_questions,
                "answered_questions": r.answered_questions,
                "correct_count": r.correct_count,
                "incorrect_count": r.incorrect_count,
                "unanswered_count": r.unanswered_count,
                "marks_awarded": str(r.marks_awarded),
                "max_marks": str(r.max_marks),
                "performance_percentage": str(r.performance_percentage),
            }
            for r in sc.dimension_breakdowns.select_related("dimension", "tag_value")
        ]
        return Response({"available": True, "dimensions": rows})


class AdminAttemptFeaturesView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsEditorialStaff]

    @extend_schema(tags=["Scoring"], summary="Get derived features for an attempt")
    def get(self, request, attempt_id):
        attempt = get_object_or_404(AssessmentAttempt, id=attempt_id)
        fc = FeatureCalculation.objects.filter(attempt=attempt, is_latest=True).first()
        if not fc:
            return Response({"available": False, "features": []})
        return Response(
            {
                "available": True,
                "version": f"{fc.calculation_version.code}@{fc.calculation_version.version_number}",
                "data_quality_notes": fc.data_quality_notes,
                "features": [
                    {
                        "feature_key": f.feature_key,
                        "category": f.category,
                        "value": f.value_json.get("value"),
                        "data_quality": f.data_quality,
                        "source_ref": f.source_ref,
                    }
                    for f in fc.features.all()
                ],
            }
        )


class AdminDiagnosticConfigsView(APIView):
    """Administrator-only access to declarative diagnostic configuration versions."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(tags=["Diagnostics"], summary="List diagnostic configuration versions (Admin only)")
    def get(self, request):
        configs = DiagnosticConfigurationVersion.objects.all()[:30]
        return Response(
            {
                "results": [
                    {
                        "id": str(c.id),
                        "code": c.code,
                        "version_number": c.version_number,
                        "description": c.description,
                        "is_active": c.is_active,
                        "rule_count": len(c.rules_json or []),
                        "created_at": c.created_at.isoformat(),
                    }
                    for c in configs
                ]
            }
        )


class AdminAttemptDiagnosticsDetailView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(tags=["Diagnostics"], summary="Get structured diagnostic findings for an attempt")
    def get(self, request, attempt_id):
        attempt = get_object_or_404(AssessmentAttempt, id=attempt_id)
        ex = DiagnosticExecution.objects.filter(attempt=attempt, is_latest=True).first()
        if not ex:
            return Response({"available": False, "findings": []})
        return Response(
            {
                "available": True,
                "status": ex.status,
                "config_version": f"{ex.config_version.code}@v{ex.config_version.version_number}"
                if ex.config_version
                else None,
                "findings": [
                    {
                        "id": str(f.id),
                        "rule_id": f.rule_id,
                        "rule_version": f.rule_version,
                        "category": f.category,
                        "title": f.title,
                        "description": f.description,
                        "priority": f.priority,
                        "source_features": f.source_features,
                        "supporting_values": f.supporting_values,
                    }
                    for f in ex.findings.all()
                ],
            }
        )


class AdminAttemptDiagnosticsProcessView(APIView):
    permission_classes = [IsAuthenticated, IsActiveNotSuspended, IsAdministrator]

    @extend_schema(tags=["Diagnostics"], summary="Trigger diagnostic processing for an attempt")
    def post(self, request, attempt_id):
        attempt = get_object_or_404(AssessmentAttempt, id=attempt_id)
        try:
            ex = run_diagnostic_processing(attempt, force_reprocess=True)
        except ValueError as exc:
            return Response(
                {"error": {"code": "cannot_process", "message": str(exc), "details": {}}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        record_audit_event(
            action="ATTEMPT_DIAGNOSTICS_PROCESSED",
            entity_type="AssessmentAttempt",
            entity_id=str(attempt.id),
            request=request,
            metadata={"execution_id": str(ex.id), "finding_count": ex.findings.count()},
        )
        return Response(
            {
                "execution_id": str(ex.id),
                "status": ex.status,
                "finding_count": ex.findings.count(),
            },
            status=status.HTTP_201_CREATED,
        )


class CandidateAttemptResultsView(APIView):
    """Candidate-safe result view enforcing ownership & report_release_mode."""

    permission_classes = [IsAuthenticated, IsActiveNotSuspended]

    @extend_schema(tags=["Candidate Results"], summary="Get candidate-facing attempt results")
    def get(self, request, attempt_id):
        attempt = get_object_or_404(
            AssessmentAttempt.objects.select_related("assessment", "assessment_version"),
            id=attempt_id,
            candidate=request.user,
        )
        if attempt.assessment_version.report_release_mode != ReportReleaseMode.IMMEDIATE:
            return Response(
                {
                    "available": False,
                    "reason": "Results for this assessment are pending administrator release.",
                }
            )
        contract = build_report_data_contract(attempt, include_item_status=False)
        return Response(contract)
