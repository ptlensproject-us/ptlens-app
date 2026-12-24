from decimal import Decimal

import pytest
from django.core.management import call_command
from django.utils import timezone

from apps.assessments.models import (
    Assessment,
    AssessmentItem,
    AssessmentStatus,
    AssessmentVersion,
    ReportReleaseMode,
)
from apps.attempts.models import AssessmentAttempt, AttemptResponse, AttemptStatus
from apps.questions.models import Question, QuestionOption, QuestionStatus, QuestionVersion
from apps.roles.constants import ROLE_ADMINISTRATOR, ROLE_CANDIDATE
from apps.scoring.models import (
    AggregatedPerformance,
    DiagnosticConfigurationVersion,
    ItemEvaluationStatus,
    ScoringCalculation,
)
from apps.scoring.services import (
    build_report_data_contract,
    compute_derived_features,
    run_diagnostic_processing,
    score_attempt,
)
from apps.taxonomy.models import QuestionTagMapping, TagDimension, TagValue


def _make_q(admin, code, correct_key, tag_values):
    q = Question.objects.create(question_code=code, status=QuestionStatus.APPROVED, created_by=admin)
    qv = QuestionVersion.objects.create(
        question=q,
        version_number=1,
        stem=f"Stem for {code}?",
        status=QuestionStatus.APPROVED,
        is_locked=True,
        created_by=admin,
    )
    for k in ("A", "B", "C", "D"):
        QuestionOption.objects.create(
            question_version=qv,
            option_key=k,
            option_text=f"Option {k}",
            is_correct=(k == correct_key),
        )
    for tv in tag_values:
        QuestionTagMapping.objects.create(question_version=qv, tag_value=tv)
    q.current_version = qv
    q.published_version = qv
    q.save(update_fields=["current_version", "published_version"])
    return q, qv


@pytest.mark.django_db
class TestPhase4ScoringAndDiagnostics:
    def test_hand_calculation_exact_match_unequal_marks_and_tags(self, make_user, auth_client):
        """Mandatory independent hand-calculation test:
        Q1: max=2, answered B (correct B)   -> 2/2 CORRECT    [anatomy]
        Q2: max=2, answered A (correct C)   -> 0/2 INCORRECT  [anatomy]
        Q3: max=1, answered D (correct D)   -> 1/1 CORRECT    [physiology]
        Q4: max=1, unanswered (correct A)   -> 0/1 UNANSWERED [physiology]
        Expected Raw Score = 3.00, Max Score = 6.00, Percentage = 50.00%
        Anatomy: 2/4 = 50.00%, Physiology: 1/2 = 50.00%
        """
        call_command("seed_taxonomy")
        admin = make_user("adm-p4@ptlens.test", role_code=ROLE_ADMINISTRATOR)
        cand = make_user("cand-p4@ptlens.test", role_code=ROLE_CANDIDATE)

        subj = TagDimension.objects.get(code="subject")
        anatomy = TagValue.objects.get(dimension=subj, code="anatomy")
        phys, _ = TagValue.objects.get_or_create(
            dimension=subj, code="physiology", defaults={"label": "Physiology"}
        )

        q1, qv1 = _make_q(admin, "Q-HC1", "B", [anatomy])
        q2, qv2 = _make_q(admin, "Q-HC2", "C", [anatomy])
        q3, qv3 = _make_q(admin, "Q-HC3", "D", [phys])
        q4, qv4 = _make_q(admin, "Q-HC4", "A", [phys])

        asm = Assessment.objects.create(
            code="ASM-HC1", title="Hand Calc Assessment", status=AssessmentStatus.PUBLISHED, created_by=admin
        )
        ver = AssessmentVersion.objects.create(
            assessment=asm,
            version_number=1,
            title=asm.title,
            question_count=4,
            report_release_mode=ReportReleaseMode.IMMEDIATE,
            status=AssessmentStatus.PUBLISHED,
            is_locked=True,
        )
        for idx, (q, qv) in enumerate([(q1, qv1), (q2, qv2), (q3, qv3), (q4, qv4)], start=1):
            AssessmentItem.objects.create(
                assessment_version=ver, question=q, question_version=qv, display_order=idx
            )
        asm.current_version = ver
        asm.published_version = ver
        asm.save(update_fields=["current_version", "published_version"])

        attempt = AssessmentAttempt.objects.create(
            candidate=cand,
            assessment=asm,
            assessment_version=ver,
            attempt_number=1,
            status=AttemptStatus.SUBMITTED,
            started_at=timezone.now(),
            submitted_at=timezone.now(),
        )
        AttemptResponse.objects.create(attempt=attempt, question_version=qv1, selected_option_keys=["B"], revision=1)
        AttemptResponse.objects.create(attempt=attempt, question_version=qv2, selected_option_keys=["A"], revision=1)
        AttemptResponse.objects.create(attempt=attempt, question_version=qv3, selected_option_keys=["D"], revision=1)
        # Q4 left unanswered

        marks_map = {
            str(qv1.id): Decimal("2.00"),
            str(qv2.id): Decimal("2.00"),
            str(qv3.id): Decimal("1.00"),
            str(qv4.id): Decimal("1.00"),
        }
        sc = score_attempt(attempt, marks_map=marks_map, actor=admin)

        # Independent hand-calculated assertions
        assert sc.raw_score == Decimal("3.00")
        assert sc.max_score == Decimal("6.00")
        assert sc.display_percentage == Decimal("50.00")
        assert sc.correct_count == 2
        assert sc.incorrect_count == 1
        assert sc.unanswered_count == 1

        statuses = {
            ir.question_version_id: ir.status for ir in sc.item_results.all()
        }
        assert statuses[qv1.id] == ItemEvaluationStatus.CORRECT
        assert statuses[qv2.id] == ItemEvaluationStatus.INCORRECT
        assert statuses[qv3.id] == ItemEvaluationStatus.CORRECT
        assert statuses[qv4.id] == ItemEvaluationStatus.UNANSWERED

        anat_agg = AggregatedPerformance.objects.get(scoring_calculation=sc, tag_value=anatomy)
        assert anat_agg.marks_awarded == Decimal("2.00")
        assert anat_agg.max_marks == Decimal("4.00")
        assert anat_agg.performance_percentage == Decimal("50.00")

        phys_agg = AggregatedPerformance.objects.get(scoring_calculation=sc, tag_value=phys)
        assert phys_agg.marks_awarded == Decimal("1.00")
        assert phys_agg.max_marks == Decimal("2.00")
        assert phys_agg.performance_percentage == Decimal("50.00")

        # Recalculation preserves history
        sc2 = score_attempt(attempt, marks_map=marks_map, force_recalculate=True, reason="Audit check", actor=admin)
        assert sc2.id != sc.id
        assert sc2.previous_calculation_id == sc.id
        assert ScoringCalculation.objects.filter(attempt=attempt).count() == 2

        # Features & diagnostics with NO active config -> 0 fabricated findings
        fc = compute_derived_features(attempt, scoring_calc=sc2)
        assert fc.features.filter(feature_key="answered_count").exists()

        diag_empty = run_diagnostic_processing(attempt)
        assert diag_empty.findings.count() == 0

        # Neutral test config (not proprietary PTLens rules)
        cfg = DiagnosticConfigurationVersion.objects.create(
            code="neutral_test_rules",
            version_number=1,
            is_active=True,
            rules_json=[
                {
                    "rule_id": "neutral_obs_1",
                    "feature_key": "display_percentage",
                    "operator": "gte",
                    "threshold": 50,
                    "category": "OBSERVATION",
                    "title": "Test Threshold Met",
                    "description": "Neutral verification rule.",
                    "priority": 10,
                    "is_active": True,
                }
            ],
            created_by=admin,
        )
        diag = run_diagnostic_processing(attempt, config_version=cfg, force_reprocess=True)
        assert diag.findings.count() == 1
        assert diag.findings.first().rule_id == "neutral_obs_1"

        # Report data contract strictly separates measured results, findings & provenance
        contract = build_report_data_contract(attempt, include_item_status=False)
        assert contract["measured_results"]["raw_score"] == "3.00"
        assert contract["measured_results"]["items"] == []
        assert len(contract["interpretation"]["findings"]) == 1
        assert contract["provenance"]["scoring_version"] == "ptlens_core_scoring@1.0.0"

        # Security: Candidate blocked from admin diagnostic configs
        assert auth_client(cand).get("/api/v1/admin/diagnostics/configurations/").status_code == 403
        # Candidate allowed own released results
        cand_res = auth_client(cand).get(f"/api/v1/candidate/attempts/{attempt.id}/results/")
        assert cand_res.status_code == 200
        assert cand_res.data["measured_results"]["display_percentage"] == "50.00"
