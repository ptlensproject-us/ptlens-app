import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  FilePlus2,
  History,
  MessageSquareText,
  Pencil,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { useToast } from "../../app/ToastContext";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { questionsService } from "../../services/endpoints";
import type { QuestionDetail, QuestionListItem, QuestionStatus, QuestionVersion } from "../../types";

function getStatusBadge(status: QuestionStatus): React.CSSProperties {
  switch (status) {
    case "APPROVED":
      return { background: "var(--pt-success-bg)", color: "var(--pt-success)" };
    case "REVIEW":
      return { background: "var(--pt-warning-bg)", color: "var(--pt-warning)" };
    case "RETIRED":
      return { background: "var(--pt-surface-secondary)", color: "var(--pt-text-muted)" };
    default:
      return { background: "var(--pt-primary-soft)", color: "var(--pt-primary-deep)" };
  }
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

export function EditorQuestionBankPage() {
  const { showToast } = useToast();

  const [questions, setQuestions] = useState<QuestionListItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("");
  const [ordering, setOrdering] = useState("-updated_at");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [historyCode, setHistoryCode] = useState<string | null>(null);
  const [versions, setVersions] = useState<QuestionVersion[]>([]);
  const [feedbackDetail, setFeedbackDetail] = useState<QuestionDetail | null>(null);

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await questionsService.list({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        difficulty: difficultyFilter || undefined,
        ordering,
        page,
      });
      setQuestions(res.results);
      setTotalCount(res.count);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, difficultyFilter, ordering, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadQuestions();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [loadQuestions]);

  function resetFilters() {
    setSearch("");
    setStatusFilter("");
    setDifficultyFilter("");
    setOrdering("-updated_at");
    setPage(1);
  }

  async function handleDuplicate(q: QuestionListItem) {
    try {
      const dup = await questionsService.duplicate(q.id);
      showToast(`Duplicated as draft ${dup.question_code}.`, "success");
      await loadQuestions();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  async function openHistory(q: QuestionListItem) {
    try {
      const list = await questionsService.versions(q.id);
      setHistoryCode(q.question_code);
      setVersions(list);
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  async function openFeedback(q: QuestionListItem) {
    try {
      const detail = await questionsService.get(q.id);
      setFeedbackDetail(detail);
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div className="d-flex flex-wrap align-items-start justify-content-between gap-3">
        <div>
          <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>
            Question Bank
          </h1>
          <p className="pt-caption mt-1 mb-0">
            Search, filter, inspect versions, duplicate drafts, and review editorial feedback.
          </p>
        </div>
        <Link
          to="/app/editor/questions/create"
          className="btn btn-primary d-inline-flex align-items-center gap-2 text-decoration-none"
          style={{
            background: "var(--pt-primary)",
            borderColor: "var(--pt-primary)",
            borderRadius: "var(--pt-radius-sm)",
            fontSize: 13.5,
            fontWeight: 500,
          }}
        >
          <FilePlus2 size={16} aria-hidden="true" />
          Create Question
        </Link>
      </div>

      {error && (
        <div role="alert" className="pt-error-summary">
          {error}
        </div>
      )}

      <div className="pt-card p-0 overflow-hidden">
        <div
          className="d-flex flex-wrap align-items-center justify-content-between gap-2"
          style={{ padding: "14px 18px", borderBottom: "1px solid var(--pt-border)" }}
        >
          <div className="position-relative" style={{ minWidth: 240, maxWidth: 340, flex: 1 }}>
            <Search
              size={15}
              style={{
                position: "absolute",
                left: 11,
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--pt-text-muted)",
              }}
              aria-hidden="true"
            />
            <input
              type="text"
              className="form-control form-control-sm"
              style={{ paddingLeft: 32, borderRadius: "var(--pt-radius-sm)" }}
              placeholder="Search by question ID or stem..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            <select
              className="form-select form-select-sm"
              style={{ width: "auto" }}
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="REVIEW">In Review</option>
              <option value="APPROVED">Approved</option>
              <option value="RETIRED">Retired</option>
            </select>

            <select
              className="form-select form-select-sm"
              style={{ width: "auto" }}
              aria-label="Filter by difficulty"
              value={difficultyFilter}
              onChange={(e) => {
                setDifficultyFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Difficulties</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>

            <select
              className="form-select form-select-sm"
              style={{ width: "auto" }}
              aria-label="Sort questions"
              value={ordering}
              onChange={(e) => {
                setOrdering(e.target.value);
                setPage(1);
              }}
            >
              <option value="-updated_at">Recently Updated</option>
              <option value="updated_at">Oldest Updated</option>
              <option value="question_code">Question ID (A–Z)</option>
              <option value="status">Status</option>
            </select>

            {(search || statusFilter || difficultyFilter || ordering !== "-updated_at") && (
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
                onClick={resetFilters}
              >
                <RotateCcw size={13} aria-hidden="true" /> Reset
              </button>
            )}
          </div>
        </div>

        <div className="table-responsive">
          <table className="table mb-0 align-middle">
            <thead>
              <tr style={{ background: "var(--pt-surface-secondary)" }}>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)", padding: "12px 18px" }}>
                  Question ID
                </th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Question Preview</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Version</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Status</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Tags</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Last Modified</th>
                <th
                  className="text-end"
                  style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)", paddingRight: 18 }}
                >
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={7} style={{ padding: "14px 18px" }}>
                      <Skeleton width="100%" height={20} />
                    </td>
                  </tr>
                ))
              ) : questions.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: 28 }}>
                    <EmptyState
                      icon={<Search size={22} aria-hidden="true" />}
                      title="No questions found"
                      description="Create a new question or adjust your search and filter criteria."
                    />
                  </td>
                </tr>
              ) : (
                questions.map((q) => (
                  <tr key={q.id} style={{ borderColor: "var(--pt-border)" }}>
                    <td style={{ padding: "12px 18px", fontFamily: "monospace", fontSize: 12.5, color: "var(--pt-text-secondary)" }}>
                      {q.question_code}
                    </td>
                    <td style={{ fontSize: 13.5, color: "var(--pt-text-primary)", maxWidth: 320 }}>
                      <div className="text-truncate">{q.stem_preview || "—"}</div>
                    </td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)" }}>v{q.current_version_number}</td>
                    <td>
                      <span
                        style={{
                          ...getStatusBadge(q.status),
                          padding: "3px 10px",
                          borderRadius: 999,
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        {q.status}
                      </span>
                    </td>
                    <td style={{ maxWidth: 200 }}>
                      <div className="d-flex flex-wrap gap-1">
                        {q.tags.length === 0 ? (
                          <span className="pt-caption">—</span>
                        ) : (
                          q.tags.slice(0, 2).map((t) => (
                            <span key={t.id} className="pt-pill pt-pill-accent" style={{ fontSize: 11 }}>
                              {t.label}
                            </span>
                          ))
                        )}
                        {q.tags.length > 2 && <span className="pt-caption">+{q.tags.length - 2}</span>}
                      </div>
                    </td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)", whiteSpace: "nowrap" }}>
                      {formatDate(q.updated_at)}
                    </td>
                    <td className="text-end" style={{ paddingRight: 18, whiteSpace: "nowrap" }}>
                      <div className="d-inline-flex align-items-center gap-1">
                        <Link
                          to={`/app/editor/questions/${q.id}`}
                          className="pt-icon-btn"
                          style={{ width: 32, height: 32 }}
                          title={q.status === "DRAFT" ? "Edit draft" : "View question"}
                          aria-label={`Open ${q.question_code}`}
                        >
                          {q.status === "DRAFT" ? <Pencil size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                        </Link>
                        <button
                          type="button"
                          className="pt-icon-btn"
                          style={{ width: 32, height: 32 }}
                          title="Duplicate as draft"
                          aria-label={`Duplicate ${q.question_code}`}
                          onClick={() => handleDuplicate(q)}
                        >
                          <Copy size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="pt-icon-btn"
                          style={{ width: 32, height: 32 }}
                          title="Version history"
                          aria-label={`Version history for ${q.question_code}`}
                          onClick={() => openHistory(q)}
                        >
                          <History size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="pt-icon-btn"
                          style={{ width: 32, height: 32 }}
                          title="Review feedback"
                          aria-label={`Review feedback for ${q.question_code}`}
                          onClick={() => openFeedback(q)}
                        >
                          <MessageSquareText size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div
          className="d-flex flex-wrap align-items-center justify-content-between gap-2"
          style={{ padding: "12px 18px", borderTop: "1px solid var(--pt-border)" }}
        >
          <span className="pt-caption">
            Showing {questions.length} of {totalCount} question{totalCount === 1 ? "" : "s"}
          </span>
          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={14} aria-hidden="true" /> Prev
            </button>
            <span className="pt-caption" style={{ minWidth: 72, textAlign: "center" }}>
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Version History Modal */}
      {historyCode && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ background: "rgba(23, 21, 43, 0.4)", zIndex: 1050 }}
          role="dialog"
          aria-modal="true"
        >
          <div className="pt-card w-100" style={{ maxWidth: 580, maxHeight: "80vh", overflowY: "auto" }}>
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="pt-section-title mb-0" style={{ fontSize: 18 }}>
                Version History · {historyCode}
              </h2>
              <button type="button" className="pt-icon-btn" style={{ width: 32, height: 32 }} onClick={() => setHistoryCode(null)} aria-label="Close">
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            {versions.length === 0 ? (
              <p className="pt-caption mb-0">No versions found.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {versions.map((v) => (
                  <div
                    key={v.id}
                    style={{
                      padding: 12,
                      borderRadius: "var(--pt-radius-sm)",
                      border: "1px solid var(--pt-border)",
                      background: "var(--pt-surface-secondary)",
                    }}
                  >
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span className="fw-semibold small">
                        v{v.version_number} {v.is_locked ? "(Locked)" : ""}
                      </span>
                      <span style={{ ...getStatusBadge(v.status), fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 999 }}>
                        {v.status}
                      </span>
                    </div>
                    <div className="small text-truncate">{v.stem}</div>
                    <div className="pt-caption mt-1">{formatDate(v.created_at)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Review Feedback Modal */}
      {feedbackDetail && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ background: "rgba(23, 21, 43, 0.4)", zIndex: 1050 }}
          role="dialog"
          aria-modal="true"
        >
          <div className="pt-card w-100" style={{ maxWidth: 560, maxHeight: "80vh", overflowY: "auto" }}>
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="pt-section-title mb-0" style={{ fontSize: 18 }}>
                Review Feedback · {feedbackDetail.question_code}
              </h2>
              <button type="button" className="pt-icon-btn" style={{ width: 32, height: 32 }} onClick={() => setFeedbackDetail(null)} aria-label="Close">
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            {feedbackDetail.review_comments.length === 0 ? (
              <p className="pt-caption mb-0">No reviewer feedback has been recorded for this question yet.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {feedbackDetail.review_comments.map((c) => (
                  <div
                    key={c.id}
                    style={{
                      padding: 12,
                      borderRadius: "var(--pt-radius-sm)",
                      border: "1px solid var(--pt-border)",
                      background: "var(--pt-surface-secondary)",
                    }}
                  >
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span className="fw-semibold small">
                        {c.action} · v{c.version_number}
                      </span>
                      <span className="pt-caption">{formatDate(c.created_at)}</span>
                    </div>
                    <div className="small">{c.comment || "No comment text."}</div>
                    <div className="pt-caption mt-1">{c.author_email || "Reviewer"}</div>
                  </div>
                ))}
              </div>
            )}
            <div className="d-flex justify-content-end gap-2 mt-3">
              <Link
                to={`/app/editor/questions/${feedbackDetail.id}`}
                className="btn btn-primary btn-sm text-decoration-none"
                style={{ background: "var(--pt-primary)", borderColor: "var(--pt-primary)" }}
              >
                Open Question
              </Link>
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setFeedbackDetail(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
