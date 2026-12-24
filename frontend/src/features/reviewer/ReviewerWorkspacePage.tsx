import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, MessageSquarePlus, RotateCcw } from "lucide-react";
import { useToast } from "../../app/ToastContext";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { reviewerService } from "../../services/endpoints";
import type { QuestionDetail } from "../../types";

const REVIEW_CHECKLIST = [
  "Question stem is clear and unambiguous",
  "Grammar and formatting are correct",
  "Sufficient information is provided to answer",
  "Answer options are valid and distinct",
  "Marked correct answer is accurate",
  "Explanation and rationale are clear",
  "References are provided where applicable",
  "Difficulty and taxonomy tags are appropriate",
];

export function ReviewerWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [detail, setDetail] = useState<QuestionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const q = await reviewerService.getQuestion(id);
      setDetail(q);
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleAddComment() {
    if (!id || !comment.trim()) return;
    setSubmitting(true);
    try {
      await reviewerService.addComment(id, comment.trim());
      setComment("");
      showToast("Comment saved.", "success");
      await load();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleApprove() {
    if (!id) return;
    if (!window.confirm(`Approve ${detail?.question_code} (v${detail?.current_version?.version_number})? The version will be locked.`)) {
      return;
    }
    setSubmitting(true);
    try {
      await reviewerService.approve(id, comment.trim());
      showToast(`${detail?.question_code} approved and locked.`, "success");
      navigate("/app/reviewer/pending-reviews");
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReturn() {
    if (!id) return;
    if (!comment.trim()) {
      showToast("Please enter a revision comment explaining the required changes.", "error");
      return;
    }
    setSubmitting(true);
    try {
      await reviewerService.returnForRevision(id, comment.trim());
      showToast(`${detail?.question_code} returned for revision.`, "success");
      navigate("/app/reviewer/pending-reviews");
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="pt-card d-flex flex-column gap-3">
        <Skeleton width="40%" height={26} />
        <Skeleton width="100%" height={120} />
      </div>
    );
  }

  if (!detail || !detail.current_version) {
    return <div className="pt-error-summary">Question not found.</div>;
  }

  const v = detail.current_version;
  const canDecide = detail.status === "REVIEW" && v.status === "REVIEW";

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div className="d-flex align-items-center gap-3">
          <Link to="/app/reviewer/pending-reviews" className="pt-icon-btn" aria-label="Back to Pending Reviews">
            <ArrowLeft size={16} aria-hidden="true" />
          </Link>
          <div>
            <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>
              Review {detail.question_code} · v{v.version_number}
            </h1>
            <p className="pt-caption mb-0">
              Status: {detail.status} · Type: {detail.question_type} · Difficulty: {v.difficulty_label || "—"}
            </p>
          </div>
        </div>
      </div>

      <div className="row g-3">
        {/* Submitted Question Preview */}
        <div className="col-12 col-lg-8 d-flex flex-column" style={{ gap: 16 }}>
          <div className="pt-card">
            <h2 className="pt-section-title mb-3" style={{ fontSize: 16 }}>Submitted Question</h2>
            <p style={{ fontSize: 15, fontWeight: 500, color: "var(--pt-text-primary)" }}>{v.stem}</p>
            {v.description && (
              <p className="small" style={{ color: "var(--pt-text-secondary)" }}>{v.description}</p>
            )}
            <div className="d-flex flex-column gap-2 mt-3">
              {v.options.map((opt) => (
                <div
                  key={opt.option_key}
                  className="p-2 rounded border d-flex justify-content-between align-items-center"
                  style={{
                    borderColor: opt.is_correct ? "var(--pt-success)" : "var(--pt-border)",
                    background: opt.is_correct ? "var(--pt-success-bg)" : "var(--pt-surface)",
                    fontSize: 14,
                  }}
                >
                  <span><strong>{opt.option_key}.</strong> {opt.option_text}</span>
                  {opt.is_correct && (
                    <span className="small fw-semibold" style={{ color: "var(--pt-success)" }}>
                      Correct Answer
                    </span>
                  )}
                </div>
              ))}
            </div>
            {v.explanation && (
              <div className="mt-3 p-3 rounded small" style={{ background: "var(--pt-surface-secondary)" }}>
                <strong>Explanation:</strong> {v.explanation}
              </div>
            )}
            {v.reference_source && (
              <div className="mt-2 small" style={{ color: "var(--pt-text-secondary)" }}>
                <strong>References:</strong> {v.reference_source}
              </div>
            )}
            {v.tags.length > 0 && (
              <div className="d-flex flex-wrap gap-1 mt-3">
                {v.tags.map((t) => (
                  <span key={t.id} className="pt-pill pt-pill-accent" style={{ fontSize: 11.5 }}>
                    {t.dimension_name}: {t.label}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Review History */}
          <div className="pt-card">
            <h2 className="pt-section-title mb-3" style={{ fontSize: 16 }}>Review & Feedback History</h2>
            {detail.review_comments.length === 0 ? (
              <p className="pt-caption mb-0">No comments or decisions recorded yet.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {detail.review_comments.map((c) => (
                  <div key={c.id} className="p-2 rounded" style={{ background: "var(--pt-surface-secondary)", fontSize: 13 }}>
                    <div className="d-flex justify-content-between fw-semibold">
                      <span>{c.action} · v{c.version_number}</span>
                      <span className="pt-caption">{new Date(c.created_at).toLocaleDateString()}</span>
                    </div>
                    <div>{c.comment || "—"}</div>
                    <div className="pt-caption">{c.author_email || "System"}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Checklist & Decision Panel */}
        <div className="col-12 col-lg-4 d-flex flex-column" style={{ gap: 16 }}>
          <div className="pt-card">
            <h2 className="pt-section-title mb-2" style={{ fontSize: 16 }}>Quality Checklist</h2>
            <div className="d-flex flex-column gap-2">
              {REVIEW_CHECKLIST.map((item, idx) => (
                <label key={idx} className="d-flex align-items-start gap-2 small" style={{ cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    className="form-check-input mt-1"
                    checked={Boolean(checked[idx])}
                    onChange={(e) => setChecked((p) => ({ ...p, [idx]: e.target.checked }))}
                  />
                  <span>{item}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="pt-card d-flex flex-column gap-2">
            <h2 className="pt-section-title mb-1" style={{ fontSize: 16 }}>Reviewer Decision</h2>
            <textarea
              rows={4}
              className="form-control form-control-sm"
              placeholder="Add feedback, correction requests, or approval notes..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center justify-content-center gap-1"
              disabled={submitting || !comment.trim()}
              onClick={handleAddComment}
            >
              <MessageSquarePlus size={14} aria-hidden="true" />
              Save Comment Only
            </button>

            {canDecide ? (
              <>
                <button
                  type="button"
                  className="btn btn-sm d-inline-flex align-items-center justify-content-center gap-1"
                  style={{ background: "var(--pt-success)", color: "#fff" }}
                  disabled={submitting}
                  onClick={handleApprove}
                >
                  <CheckCircle2 size={14} aria-hidden="true" />
                  Approve Question
                </button>
                <button
                  type="button"
                  className="btn btn-sm d-inline-flex align-items-center justify-content-center gap-1"
                  style={{ background: "var(--pt-danger)", color: "#fff" }}
                  disabled={submitting}
                  onClick={handleReturn}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  Return for Revision
                </button>
              </>
            ) : (
              <div className="pt-caption text-center mt-1">
                This question is currently <strong>{detail.status}</strong> and not awaiting a decision.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
