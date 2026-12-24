import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MessageSquareText, Send, X } from "lucide-react";
import { useToast } from "../../app/ToastContext";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { questionsService } from "../../services/endpoints";
import type { QuestionDetail, QuestionListItem, QuestionStatus } from "../../types";

type TabKey = "ALL" | "REVIEW" | "APPROVED" | "RETURNED";

function badgeStyle(status: QuestionStatus): React.CSSProperties {
  if (status === "APPROVED") return { background: "var(--pt-success-bg)", color: "var(--pt-success)" };
  if (status === "REVIEW") return { background: "var(--pt-warning-bg)", color: "var(--pt-warning)" };
  return { background: "var(--pt-danger-bg)", color: "var(--pt-danger)" };
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

export function EditorSubmissionsPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<TabKey>("ALL");
  const [items, setItems] = useState<QuestionListItem[]>([]);
  const [returnedItems, setReturnedItems] = useState<
    Array<{ id: string; question_code: string; title: string; detail: string; status: QuestionStatus; updated_at: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<QuestionDetail | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === "RETURNED") {
        const summary = await questionsService.getEditorDashboard();
        setReturnedItems(summary.work_queue.filter((w) => w.type === "RETURNED"));
      } else if (tab === "ALL") {
        const [reviewRes, approvedRes] = await Promise.all([
          questionsService.list({ status: "REVIEW", ordering: "-updated_at" }),
          questionsService.list({ status: "APPROVED", ordering: "-updated_at" }),
        ]);
        setItems([...reviewRes.results, ...approvedRes.results]);
      } else {
        const res = await questionsService.list({ status: tab, ordering: "-updated_at" });
        setItems(res.results);
      }
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function openFeedback(id: string) {
    try {
      const detail = await questionsService.get(id);
      setFeedback(detail);
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div>
        <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>
          Submitted for Review
        </h1>
        <p className="pt-caption mt-1 mb-0">
          Track submitted questions, approved versions, and reviewer revision feedback.
        </p>
      </div>

      {error && <div role="alert" className="pt-error-summary">{error}</div>}

      <div className="d-flex flex-wrap gap-2">
        {(
          [
            { key: "ALL", label: "All Submissions" },
            { key: "REVIEW", label: "Awaiting Review" },
            { key: "APPROVED", label: "Approved" },
            { key: "RETURNED", label: "Returned for Revision" },
          ] as Array<{ key: TabKey; label: string }>
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            className="btn btn-sm"
            style={{
              borderRadius: 999,
              padding: "6px 14px",
              fontSize: 13,
              fontWeight: 500,
              border: "1px solid var(--pt-border)",
              background: tab === t.key ? "var(--pt-primary)" : "var(--pt-surface)",
              color: tab === t.key ? "#fff" : "var(--pt-text-secondary)",
            }}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="pt-card p-0 overflow-hidden">
        <div className="table-responsive">
          <table className="table mb-0 align-middle">
            <thead>
              <tr style={{ background: "var(--pt-surface-secondary)" }}>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)", padding: "12px 18px" }}>
                  Question ID
                </th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>
                  Question Preview
                </th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>
                  {tab === "RETURNED" ? "Reviewer Feedback" : "Version"}
                </th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Status</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Last Updated</th>
                <th className="text-end" style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)", paddingRight: 18 }}>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} style={{ padding: 18 }}>
                    <Skeleton width="100%" height={22} />
                  </td>
                </tr>
              ) : tab === "RETURNED" ? (
                returnedItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: 28 }}>
                      <EmptyState
                        icon={<Send size={22} aria-hidden="true" />}
                        title="No returned revisions"
                        description="Questions returned by reviewers with feedback will appear here."
                      />
                    </td>
                  </tr>
                ) : (
                  returnedItems.map((r) => (
                    <tr key={r.id} style={{ borderColor: "var(--pt-border)" }}>
                      <td style={{ padding: "12px 18px", fontFamily: "monospace", fontSize: 12.5 }}>{r.question_code}</td>
                      <td style={{ fontSize: 13.5, maxWidth: 280 }}><div className="text-truncate">{r.title}</div></td>
                      <td style={{ fontSize: 13, color: "var(--pt-text-secondary)", maxWidth: 260 }}><div className="text-truncate">{r.detail}</div></td>
                      <td>
                        <span style={{ ...badgeStyle("DRAFT"), padding: "3px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600 }}>
                          Returned
                        </span>
                      </td>
                      <td style={{ fontSize: 13, color: "var(--pt-text-secondary)", whiteSpace: "nowrap" }}>{formatDate(r.updated_at)}</td>
                      <td className="text-end" style={{ paddingRight: 18 }}>
                        <div className="d-inline-flex gap-1">
                          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => openFeedback(r.id)}>
                            Feedback
                          </button>
                          <Link
                            to={`/app/editor/questions/${r.id}`}
                            className="btn btn-sm btn-primary text-decoration-none"
                            style={{ background: "var(--pt-primary)", borderColor: "var(--pt-primary)" }}
                          >
                            Edit & Resubmit
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))
                )
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: 28 }}>
                    <EmptyState
                      icon={<Send size={22} aria-hidden="true" />}
                      title="No submissions in this view"
                      description="Submit draft questions from My Drafts or the Question Editor to track them here."
                    />
                  </td>
                </tr>
              ) : (
                items.map((q) => (
                  <tr key={q.id} style={{ borderColor: "var(--pt-border)" }}>
                    <td style={{ padding: "12px 18px", fontFamily: "monospace", fontSize: 12.5 }}>{q.question_code}</td>
                    <td style={{ fontSize: 13.5, maxWidth: 340 }}><div className="text-truncate">{q.stem_preview || "—"}</div></td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)" }}>v{q.current_version_number}</td>
                    <td>
                      <span style={{ ...badgeStyle(q.status), padding: "3px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600 }}>
                        {q.status}
                      </span>
                    </td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)", whiteSpace: "nowrap" }}>{formatDate(q.updated_at)}</td>
                    <td className="text-end" style={{ paddingRight: 18 }}>
                      <div className="d-inline-flex gap-1">
                        <button
                          type="button"
                          className="pt-icon-btn"
                          style={{ width: 32, height: 32 }}
                          title="View feedback"
                          onClick={() => openFeedback(q.id)}
                        >
                          <MessageSquareText size={14} aria-hidden="true" />
                        </button>
                        <Link to={`/app/editor/questions/${q.id}`} className="btn btn-sm btn-outline-secondary">
                          View
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {feedback && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ background: "rgba(23, 21, 43, 0.45)", zIndex: 1050 }}
          role="dialog"
          aria-modal="true"
        >
          <div className="pt-card w-100" style={{ maxWidth: 540, maxHeight: "80vh", overflowY: "auto" }}>
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="pt-section-title mb-0" style={{ fontSize: 18 }}>
                Review Feedback · {feedback.question_code}
              </h2>
              <button type="button" className="pt-icon-btn" style={{ width: 32, height: 32 }} onClick={() => setFeedback(null)} aria-label="Close">
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            {feedback.review_comments.length === 0 ? (
              <p className="pt-caption mb-0">No reviewer feedback recorded yet.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {feedback.review_comments.map((c) => (
                  <div key={c.id} className="p-3 rounded" style={{ background: "var(--pt-surface-secondary)", fontSize: 13 }}>
                    <div className="d-flex justify-content-between fw-semibold mb-1">
                      <span>{c.action} · v{c.version_number}</span>
                      <span className="pt-caption">{formatDate(c.created_at)}</span>
                    </div>
                    <div>{c.comment || "No comment text."}</div>
                    <div className="pt-caption mt-1">{c.author_email || "Reviewer"}</div>
                  </div>
                ))}
              </div>
            )}
            <div className="d-flex justify-content-end gap-2 mt-3">
              <Link
                to={`/app/editor/questions/${feedback.id}`}
                className="btn btn-sm btn-primary text-decoration-none"
                style={{ background: "var(--pt-primary)", borderColor: "var(--pt-primary)" }}
              >
                Open Question
              </Link>
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setFeedback(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
