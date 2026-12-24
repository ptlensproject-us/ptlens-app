from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.questions.models import (
    Question,
    QuestionOption,
    QuestionReviewComment,
    QuestionStatus,
    QuestionType,
    QuestionVersion,
)
from apps.roles.constants import ROLE_ADMINISTRATOR, ROLE_CONTENT_EDITOR, ROLE_REVIEWER
from apps.taxonomy.models import QuestionTagMapping, TagValue

User = get_user_model()

# 45 original synthetic development/testing MCQs (not official licensure items).
# Tuple: (code, group, difficulty, subject_code, topic_code, knowledge_code, skill_code, qtype_code, stem, options_list, correct_key, explanation)
DEMO_QUESTIONS = [
    # --- GROUP A: PROFESSIONAL FOUNDATIONS (15 items: 5 Easy, 7 Medium, 3 Hard) ---
    ("PTL-DEMO-001", "A", "Easy", "professional-knowledge", "fundamental-concepts", "recall", "decision-making", "conceptual",
     "What is the primary purpose of maintaining standardized documentation records in professional practice?",
     ["To create an auditable, accurate history of actions and decisions", "To replace verbal communication entirely", "To reduce the length of daily schedules", "To eliminate supervisory oversight"],
     "A", "Standardized records establish traceability, accountability, and continuity across teams."),
    ("PTL-DEMO-002", "A", "Easy", "professional-ethics", "professional-responsibilities", "understanding", "critical-thinking", "conceptual",
     "Which principle requires a practitioner to treat all individuals fairly and without bias?",
     ["Efficiency", "Impartiality", "Delegation", "Expediency"],
     "B", "Impartiality ensures equitable treatment and objective professional judgment."),
    ("PTL-DEMO-003", "A", "Easy", "professional-ethics", "compliance", "recall", "decision-making", "conceptual",
     "What should a practitioner do with confidential client information after completing an assignment?",
     ["Share it on public forums as a case study", "Store it on an unsecured personal device", "Protect and retain it strictly according to privacy policy", "Forward it to unrelated colleagues"],
     "C", "Confidential information must remain safeguarded under applicable retention and privacy policies."),
    ("PTL-DEMO-004", "A", "Easy", "professional-knowledge", "fundamental-concepts", "recall", "logical-reasoning", "conceptual",
     "Which document typically defines the minimum expectations for acceptable conduct within a profession?",
     ["Marketing brochure", "Code of Conduct", "Payroll ledger", "Event calendar"],
     "B", "A Code of Conduct formalizes core ethical and behavioral standards."),
    ("PTL-DEMO-005", "A", "Easy", "professional-knowledge", "professional-responsibilities", "understanding", "problem-solving", "conceptual",
     "Why is continuing professional development encouraged across regulated disciplines?",
     ["To replace initial qualification requirements", "To keep knowledge and skills aligned with evolving standards", "To guarantee promotion automatically", "To avoid peer feedback"],
     "B", "Ongoing learning ensures practitioners stay current with updated guidelines and evidence."),
    ("PTL-DEMO-006", "A", "Medium", "professional-ethics", "decision-making", "application", "critical-thinking", "scenario-based",
     "A professional encounters a situation where two different procedures appear to be applicable. What is the most appropriate first action?",
     ["Immediately choose the faster procedure", "Review the applicable professional guidelines", "Ignore the conflicting requirements", "Delegate the decision without investigation"],
     "B", "Reviewing official guidelines clarifies precedence and reduces compliance risk."),
    ("PTL-DEMO-007", "A", "Medium", "professional-ethics", "professional-responsibilities", "application", "decision-making", "scenario-based",
     "A practitioner discovers a minor factual error in a submitted report that has not yet been distributed. What is the best response?",
     ["Wait to see if anyone notices", "Delete the entire archive without record", "Correct the error transparently and document the revision", "Blame the formatting software"],
     "C", "Transparent correction with version tracking preserves integrity and auditability."),
    ("PTL-DEMO-008", "A", "Medium", "professional-knowledge", "compliance", "understanding", "logical-reasoning", "application-based",
     "Which factor most directly determines whether a professional action falls within one's scope of practice?",
     ["Personal confidence alone", "Informal encouragement from peers", "Formal authorization, training, and regulatory boundaries", "Client preference overriding safety rules"],
     "C", "Scope of practice is anchored in formal licensure, verified competency, and regulation."),
    ("PTL-DEMO-009", "A", "Medium", "professional-ethics", "compliance", "application", "critical-thinking", "scenario-based",
     "When a potential conflict of interest is identified before a project begins, what is the most defensible step?",
     ["Proceed silently unless challenged", "Disclose the potential conflict through formal channels", "Hide the relationship in project notes", "Reassign blame to a junior team member"],
     "B", "Proactive disclosure enables appropriate mitigation or recusal."),
    ("PTL-DEMO-010", "A", "Medium", "professional-knowledge", "fundamental-concepts", "understanding", "problem-solving", "conceptual",
     "What distinguishes informed consent from simple acknowledgment of receipt?",
     ["Informed consent includes comprehension of risks, alternatives, and voluntary agreement", "Acknowledgment always requires two witnesses", "Informed consent applies only to verbal agreements", "There is no meaningful difference"],
     "A", "Informed consent requires clear disclosure, understanding, and voluntary agreement."),
    ("PTL-DEMO-011", "A", "Medium", "professional-knowledge", "professional-responsibilities", "application", "decision-making", "application-based",
     "Before delegating a task to an assistant, what must a supervising professional verify first?",
     ["Whether the assistant has free time later that month", "Whether the task is delegable and the assistant is competent to perform it", "Whether the client prefers fewer updates", "Whether paperwork can be skipped"],
     "B", "Safe delegation requires task eligibility, confirmed competence, and appropriate oversight."),
    ("PTL-DEMO-012", "A", "Medium", "professional-ethics", "fundamental-concepts", "understanding", "critical-thinking", "conceptual",
     "Why should version history be preserved when formal policies are updated?",
     ["To make historical decisions reproducible under the rules in effect at that time", "To double the size of backups unnecessarily", "To prevent staff from reading new policies", "To keep obsolete drafts active in production"],
     "A", "Historical policy versions allow accurate auditing of past compliance and decisions."),
    ("PTL-DEMO-013", "A", "Hard", "professional-ethics", "decision-making", "analysis", "critical-thinking", "scenario-based",
     "A deadline conflicts with a mandatory verification step designed to prevent harm. How should the practitioner resolve this tension?",
     ["Skip verification to satisfy the deadline", "Complete the mandatory verification and communicate the schedule impact early", "Mark verification complete before performing it", "Outsource the signature without review"],
     "B", "Safety and compliance obligations outweigh arbitrary deadlines; proactive communication manages expectations."),
    ("PTL-DEMO-014", "A", "Hard", "professional-knowledge", "compliance", "analysis", "logical-reasoning", "application-based",
     "An audit identifies consistent informal workarounds to a required control. What is the strongest root-cause response?",
     ["Ignore the audit because no incident occurred", "Remove the control without impact analysis", "Evaluate why the workflow causes friction and align training or control design", "Punish one individual without reviewing the process"],
     "C", "Systemic workarounds indicate design or training gaps that require structured root-cause remediation."),
    ("PTL-DEMO-015", "A", "Hard", "professional-ethics", "professional-responsibilities", "analysis", "decision-making", "scenario-based",
     "Two stakeholders interpret an ethical guideline differently, leading to incompatible recommendations. What best supports a defensible resolution?",
     ["Select the option favored by the louder stakeholder", "Document both interpretations, evaluate against primary principles, and seek formal guidance if unresolved", "Flip a coin to remain neutral", "Delay indefinitely without documenting options"],
     "B", "Structured documentation, principle-based analysis, and formal escalation ensure accountability."),

    # --- GROUP B: APPLIED REASONING (15 items: 4 Easy, 7 Medium, 4 Hard) ---
    ("PTL-DEMO-016", "B", "Easy", "analytical-reasoning", "applied-reasoning", "recall", "logical-reasoning", "conceptual",
     "Which of the following best describes a necessary first step when solving a structured problem?",
     ["Choosing a solution immediately", "Clearly defining the problem and known constraints", "Publishing results before testing", "Skipping background data"],
     "B", "Accurate problem framing prevents solving the wrong issue."),
    ("PTL-DEMO-017", "B", "Easy", "analytical-reasoning", "problem-solving", "understanding", "problem-solving", "application-based",
     "A team records 18 completed tasks out of 24 planned tasks in a sprint. What percentage of planned tasks were completed?",
     ["60%", "70%", "75%", "80%"],
     "C", "18 divided by 24 equals 0.75, or 75%."),
    ("PTL-DEMO-018", "B", "Easy", "analytical-reasoning", "decision-making", "understanding", "logical-reasoning", "conceptual",
     "When two events occur at the same time, what can be concluded without additional evidence?",
     ["The first event definitely caused the second", "The events are correlated or coincident, not necessarily causal", "The second event is impossible", "Both events share identical causes always"],
     "B", "Temporal coincidence or correlation does not establish causation."),
    ("PTL-DEMO-019", "B", "Easy", "analytical-reasoning", "applied-reasoning", "recall", "critical-thinking", "conceptual",
     "Which bias occurs when a reviewer gives disproportionate weight to the very first piece of information encountered?",
     ["Confirmation bias", "Anchoring bias", "Survivorship bias", "Hindsight bias"],
     "B", "Anchoring bias causes over-reliance on initial reference points during evaluation."),
    ("PTL-DEMO-020", "B", "Medium", "analytical-reasoning", "problem-solving", "application", "problem-solving", "application-based",
     "If Process X takes 12 minutes per batch and Process Y takes 8 minutes per batch, how much time is saved per 5 batches by switching from X to Y?",
     ["10 minutes", "15 minutes", "20 minutes", "25 minutes"],
     "C", "(12 - 8) × 5 = 20 minutes saved."),
    ("PTL-DEMO-021", "B", "Medium", "analytical-reasoning", "decision-making", "application", "decision-making", "scenario-based",
     "A decision tree evaluates four options with equal cost. Option C meets all mandatory criteria and two optional criteria; Option A fails one mandatory criterion. Which should be prioritized?",
     ["Option A because it has higher speed", "Option C because mandatory criteria must be satisfied first", "Neither, reject both without review", "Select randomly between A and C"],
     "B", "Failing a mandatory criterion disqualifies an option regardless of optional benefits."),
    ("PTL-DEMO-022", "B", "Medium", "analytical-reasoning", "applied-reasoning", "analysis", "logical-reasoning", "application-based",
     "Premise 1: All validated records pass schema checks. Premise 2: Record R failed schema checks. Which conclusion follows logically?",
     ["Record R is validated", "Record R is not validated", "All records failed schema checks", "Schema checks are unreliable"],
     "B", "By modus tollens, failing a necessary condition rules out being validated."),
    ("PTL-DEMO-023", "B", "Medium", "analytical-reasoning", "problem-solving", "application", "critical-thinking", "scenario-based",
     "Support tickets dropped 30% on the exact day a ticket form broke. What is the most accurate interpretation?",
     ["Customer satisfaction improved 30%", "Ticket intake may be impaired, so intake health must be verified first", "Support staffing can immediately be cut by 30%", "Product defects disappeared overnight"],
     "B", "Instrument or pipeline failure can artificially suppress reported metrics."),
    ("PTL-DEMO-024", "B", "Medium", "analytical-reasoning", "decision-making", "application", "problem-solving", "application-based",
     "A queue processes 6 items per hour. If 24 items arrive before processing begins, how many hours are required to clear the initial backlog (assuming no new arrivals)?",
     ["2 hours", "3 hours", "4 hours", "6 hours"],
     "C", "24 items ÷ 6 items/hour = 4 hours."),
    ("PTL-DEMO-025", "B", "Medium", "analytical-reasoning", "applied-reasoning", "understanding", "critical-thinking", "conceptual",
     "Why is checking the denominator essential when comparing performance percentages across two cohorts?",
     ["Small denominators produce larger percentage swings from fewer observations", "Percentages do not depend on sample size", "Larger denominators always mean lower scores", "Denominators only affect raw counts"],
     "A", "Small sample sizes create volatile percentages that can mislead comparisons."),
    ("PTL-DEMO-026", "B", "Medium", "analytical-reasoning", "problem-solving", "analysis", "logical-reasoning", "application-based",
     "A dataset contains values 4, 5, 5, 6, and 40. Which measure of central tendency best represents a typical observation?",
     ["Mean (12)", "Median (5)", "Range (36)", "Maximum (40)"],
     "B", "The median resists distortion from the extreme outlier value of 40."),
    ("PTL-DEMO-027", "B", "Hard", "analytical-reasoning", "decision-making", "analysis", "critical-thinking", "scenario-based",
     "An intervention shows improved averages overall, yet worsens outcomes in two smaller subgroups. Which analytical phenomenon may be present?",
     ["Sampling perfection", "Simpson's paradox or subgroup masking", "Linear convergence", "Rounding neutrality"],
     "B", "Aggregate averages can obscure or reverse important subgroup trends."),
    ("PTL-DEMO-028", "B", "Hard", "analytical-reasoning", "applied-reasoning", "analysis", "logical-reasoning", "application-based",
     "If a test system rejects duplicate client event IDs only after writing the event, what risk arises under concurrent retries?",
     ["Zero risk because retries always wait sequentially", "Race conditions may produce duplicate rows before rejection occurs", "Passwords become invalid", "Time zones change automatically"],
     "B", "Idempotency must be enforced via atomic database uniqueness constraints prior to or during insert."),
    ("PTL-DEMO-029", "B", "Hard", "analytical-reasoning", "problem-solving", "analysis", "problem-solving", "application-based",
     "Component A has 90% reliability and Component B (in series) has 90% reliability. Assuming independence, what is the combined system reliability?",
     ["90%", "85%", "81%", "99%"],
     "C", "Series reliability multiplies independent probabilities: 0.90 × 0.90 = 0.81 (81%)."),
    ("PTL-DEMO-030", "B", "Hard", "analytical-reasoning", "decision-making", "analysis", "decision-making", "scenario-based",
     "When comparing two diagnostic hypotheses supported by identical current observations, what strengthens discrimination between them?",
     ["Ignoring observations that conflict with the favorite hypothesis", "Gathering targeted evidence predicted to differ between the two hypotheses", "Increasing the confidence label arbitrarily", "Averaging incompatible conclusions"],
     "B", "Discriminating evidence tests distinct predictions of competing hypotheses."),

    # --- GROUP C: PROFESSIONAL SCENARIOS (15 items: 3 Easy, 7 Medium, 5 Hard) ---
    ("PTL-DEMO-031", "C", "Easy", "professional-knowledge", "compliance", "understanding", "decision-making", "scenario-based",
     "A candidate reports they cannot see an assessment immediately after paying. What is the first support check?",
     ["Ask the candidate to pay a second time immediately", "Verify payment confirmation and corresponding entitlement record", "Delete the candidate's account", "Grant unrestricted admin privileges"],
     "B", "Checking payment status and entitlement creation quickly pinpoints access sync gaps."),
    ("PTL-DEMO-032", "C", "Easy", "professional-ethics", "professional-responsibilities", "understanding", "critical-thinking", "scenario-based",
     "A reviewer notices they are asked to approve a question they authored themselves. What is the proper action?",
     ["Approve it immediately to save time", "Recuse themselves and request an independent reviewer", "Modify the timestamp to hide authorship", "Publish without recording feedback"],
     "B", "Separation of duties requires independent review to protect content integrity."),
    ("PTL-DEMO-033", "C", "Easy", "professional-knowledge", "fundamental-concepts", "recall", "problem-solving", "scenario-based",
     "A browser accidentally closes midway through a timed assessment that supports recovery. What should happen when the candidate reconnects?",
     ["All saved answers are permanently erased", "The candidate resumes the same attempt with server-authoritative remaining time", "The timer resets back to full duration automatically", "A brand-new unlinked account is created"],
     "B", "Server-authoritative attempts preserve saved responses and true remaining time."),
    ("PTL-DEMO-034", "C", "Medium", "professional-ethics", "compliance", "application", "decision-making", "scenario-based",
     "A support agent receives a request to disclose another candidate's score to a third party without written authorization. What should the agent do?",
     ["Send the score verbally to be helpful", "Decline disclosure and follow privacy verification policy", "Post the score in a shared spreadsheet", "Forward the full attempt event log"],
     "B", "Candidate records are confidential and require documented authorization before disclosure."),
    ("PTL-DEMO-035", "C", "Medium", "analytical-reasoning", "problem-solving", "application", "critical-thinking", "scenario-based",
     "An automated export fails silently with empty rows after a schema update. What diagnostic check should run first?",
     ["Distribute the empty file as completed", "Validate field mappings and query filters against the updated schema", "Re-run the identical export ten times", "Disable error logging permanently"],
     "B", "Empty export outputs commonly stem from mismatched column or filter mappings."),
    ("PTL-DEMO-036", "C", "Medium", "professional-knowledge", "decision-making", "application", "decision-making", "scenario-based",
     "An editorial team finds an outdated reference inside an approved question that has already been taken by candidates. How should it be updated?",
     ["Overwrite the historical version directly in the database", "Create a new question version while keeping the administered version immutable", "Delete all prior attempts referencing the question", "Hide the question from historical reports"],
     "B", "Versioning preserves exact historical reproducibility while allowing future assessments to improve."),
    ("PTL-DEMO-037", "C", "Medium", "professional-ethics", "professional-responsibilities", "application", "critical-thinking", "scenario-based",
     "A staff member requests temporary elevated admin access to fix a minor content typo. What aligns best with least-privilege principles?",
     ["Grant permanent Administrator role", "Deny unnecessary elevation and resolve via the authorized content workflow", "Share an administrator's password", "Disable RBAC checks temporarily"],
     "B", "Least privilege restricts access to only the role capabilities strictly required."),
    ("PTL-DEMO-038", "C", "Medium", "analytical-reasoning", "applied-reasoning", "application", "problem-solving", "scenario-based",
     "Two identical webhook notifications arrive for the same completed payment. What outcome must the commerce engine guarantee?",
     ["Create two separate entitlements to be safe", "Process idempotently so exactly one entitlement exists per order/assessment", "Refund the payment automatically", "Reject all future payments from that user"],
     "B", "Idempotent webhook processing prevents duplicate access grants during provider retries."),
    ("PTL-DEMO-039", "C", "Medium", "professional-knowledge", "compliance", "understanding", "decision-making", "scenario-based",
     "A candidate opens the same examination in two browser tabs simultaneously. Which safeguard protects data integrity?",
     ["Allow both tabs to overwrite responses freely", "Track active sessions and apply revision/idempotency controls server-side", "Disable autosave entirely", "Merge unrelated candidates' answers"],
     "B", "Server-side session tracking and revision checks prevent conflicting tab writes."),
    ("PTL-DEMO-040", "C", "Medium", "professional-ethics", "decision-making", "application", "critical-thinking", "scenario-based",
     "An analytics report displays raw dwell time of 4 minutes on one item. What conclusion is scientifically defensible from dwell time alone?",
     ["The candidate was definitely anxious", "The candidate was distracted by social media", "Only that the item remained open for 4 minutes; underlying mental state cannot be inferred from duration alone", "The candidate definitely mastered the topic"],
     "C", "Raw timing signals cannot establish internal cognitive or emotional states without additional evidence."),
    ("PTL-DEMO-041", "C", "Hard", "professional-ethics", "compliance", "analysis", "decision-making", "scenario-based",
     "A stakeholder asks to edit historical raw interaction events to make average completion times look faster. What is the mandatory response?",
     ["Modify the timestamps quietly", "Refuse alteration because raw events must remain immutable and append-only", "Delete slow candidate sessions", "Change the server clock during future exams"],
     "B", "Altering raw telemetry corrupts auditability, reproducibility, and scientific validity."),
    ("PTL-DEMO-042", "C", "Hard", "analytical-reasoning", "problem-solving", "analysis", "logical-reasoning", "scenario-based",
     "An assessment fails pre-publish validation because 1 question is still in DRAFT status and 1 lacks a required Subject tag. What should happen?",
     ["Publish anyway and fix tags later", "Block publishing until all items are approved and tagged completely", "Remove the required-tag rule globally", "Assign arbitrary tags without review"],
     "B", "Pre-publish gates protect assessment integrity and downstream tag-based analytics."),
    ("PTL-DEMO-043", "C", "Hard", "professional-knowledge", "decision-making", "analysis", "critical-thinking", "scenario-based",
     "A candidate claims a selected answer disappeared during a brief Wi-Fi outage. Which record sequence best resolves the dispute objectively?",
     ["Personal memory of the support agent", "Ordered immutable attempt events, response revision history, and autosave confirmations", "Browser screenshot without timestamps", "Total score percentage only"],
     "B", "Ordered response revisions and autosave telemetry provide defensible, auditable proof."),
    ("PTL-DEMO-044", "C", "Hard", "professional-ethics", "professional-responsibilities", "analysis", "decision-making", "scenario-based",
     "A scoring formula is revised after 100 candidates have already received reports. How must historical reports be preserved?",
     ["Overwrite old scores silently without versioning", "Store the new calculation version separately and preserve historical report snapshots", "Erase all previous reports", "Avoid documenting which formula generated each report"],
     "B", "Calculation versioning ensures historical reports stay reproducible under the algorithm used at issuance."),
    ("PTL-DEMO-045", "C", "Hard", "analytical-reasoning", "applied-reasoning", "analysis", "critical-thinking", "scenario-based",
     "A controlled attempt reset is approved for a candidate who suffered a verified platform outage. What must be preserved?",
     ["Only the new attempt; delete the old attempt completely", "The original attempt, responses, events, reset reason, requester, approver, and timestamp alongside the new attempt", "Reset without any audit entry", "Alter the original attempt's answers to blank"],
     "B", "Controlled resets never destroy historical evidence; full audit lineage is mandatory."),
]


class Command(BaseCommand):
    help = "Idempotently seed 45 synthetic DEMO MCQs (PTL-DEMO-001..045) through approved workflow."

    def add_arguments(self, parser):
        parser.add_argument("--allow-non-debug", action="store_true")

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.DEBUG and not options["allow_non_debug"]:
            raise CommandError("Refusing to seed demo questions when DEBUG=False. Pass --allow-non-debug for staging.")

        call_command("seed_demo_taxonomy", allow_non_debug=options["allow_non_debug"])

        editor = (
            User.objects.filter(user_roles__role__code=ROLE_CONTENT_EDITOR, is_active=True).first()
            or User.objects.filter(user_roles__role__code=ROLE_ADMINISTRATOR).first()
        )
        reviewer = (
            User.objects.filter(user_roles__role__code=ROLE_REVIEWER, is_active=True).first()
            or User.objects.filter(user_roles__role__code=ROLE_ADMINISTRATOR).first()
        )

        # Build fast lookup map: (dim_code, val_code) -> TagValue
        tag_map = {
            (tv.dimension.code, tv.code): tv
            for tv in TagValue.objects.select_related("dimension").all()
        }

        created_count = 0
        for row in DEMO_QUESTIONS:
            (
                code,
                group,
                diff_label,
                subj_code,
                topic_code,
                know_code,
                skill_code,
                qtype_code,
                stem,
                opts,
                correct_key,
                explanation,
            ) = row

            existing = Question.objects.filter(question_code=code).first()
            if existing:
                continue

            question = Question.objects.create(
                question_code=code,
                question_type=QuestionType.MCQ_SINGLE,
                status=QuestionStatus.APPROVED,
                latest_version_number=1,
                created_by=editor,
                updated_by=reviewer,
            )
            now = timezone.now()
            version = QuestionVersion.objects.create(
                question=question,
                version_number=1,
                stem=stem,
                description=f"[DEMO Group {group}] Synthetic development item for testing telemetry & scoring.",
                explanation=explanation,
                reference_source="DEMO synthetic development content — not official licensure content.",
                difficulty_label=diff_label,
                status=QuestionStatus.APPROVED,
                is_locked=False,
                created_by=editor,
                submitted_at=now,
                reviewed_at=now,
                reviewed_by=reviewer,
            )

            keys = ["A", "B", "C", "D"]
            for idx, (k, text) in enumerate(zip(keys, opts), start=1):
                QuestionOption.objects.create(
                    question_version=version,
                    option_key=k,
                    option_text=text,
                    is_correct=(k == correct_key),
                    display_order=idx,
                )

            dim_pairs = [
                ("subject", subj_code),
                ("topic", topic_code),
                ("difficulty", diff_label.lower()),
                ("knowledge-area", know_code),
                ("skill", skill_code),
                ("question-type", qtype_code),
            ]
            for d_code, v_code in dim_pairs:
                tv = tag_map.get((d_code, v_code))
                if tv:
                    QuestionTagMapping.objects.get_or_create(
                        question_version=version,
                        tag_value=tv,
                        defaults={"assigned_by": editor},
                    )

            # Record explicit workflow history before locking v1
            QuestionReviewComment.objects.create(
                question=question,
                question_version=version,
                author=editor,
                action=QuestionReviewComment.Action.SUBMITTED,
                comment="[DEMO] Submitted via development seeder for review.",
            )
            QuestionReviewComment.objects.create(
                question=question,
                question_version=version,
                author=reviewer,
                action=QuestionReviewComment.Action.APPROVED,
                comment="[DEMO] Approved via development seeder for demo assessment assembly.",
            )

            version.is_locked = True
            version.save(update_fields=["is_locked", "updated_at"])

            question.current_version = version
            question.published_version = version
            question.save(update_fields=["current_version", "published_version", "updated_at"])
            created_count += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Demo questions seeded: {len(DEMO_QUESTIONS)} defined ({created_count} newly created, all APPROVED & locked)."
            )
        )
