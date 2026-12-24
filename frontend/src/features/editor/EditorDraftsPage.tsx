import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  FileEdit,
  FilePlus2,
  Pencil,
  Search,
  Send,
} from "lucide-react";
import { useToast } from "../../app/ToastContext";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { questionsService } from "../../services/endpoints";
import type { QuestionListItem } from "../../types";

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

export function EditorDraftsPage() {
  const { showToast } = useToast();

  const [drafts, setDrafts] = useState<QuestionListItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [search, setSearch] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [ordering, setOrdering] = useState("-updated_at");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const loadDrafts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await questionsService.list({
        status: "DRAFT",
        search: search.trim() || undefined,
        difficulty: difficulty || undefined,
        ordering,
        page,
      });
      setDrafts(res.results);
      setTotalCount(res.count);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, difficulty, ordering, page]);

  useEffect(() => {
    const t = window.setTimeout(loadDrafts, 200);
    return () => window.clearTimeout(t);
  }, [loadDrafts]);

  async function handleSubmitReview(q: QuestionListItem) {
    setSubmittingId(q.id);
    try {
      await questionsService.submitReview(q.id, "Submitted from My Drafts.");
      showToast(`${q.question_code} submitted for review.`, "success");
      await loadDrafts();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setSubmittingId(null);
    }
  }

  async function handleDuplicate(q: QuestionListItem) {
    try {
      const dup = await questionsService.duplicate(q.id);
      showToast(`Duplicated as ${dup.question_code}.`, "success");
      await loadDrafts();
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
            My Drafts
          </h1>
          <p className="pt-caption mt-1 mb-0">
            Work on unpublished draft questions before submitting them for editorial review.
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
          New Draft
        </Link>
      </div>

      {error && <div role="alert" className="pt-error-summary">{error}</div>}

      <div className="pt-card p-0 overflow-hidden">
        <div
          className="d-flex flex-wrap align-items-center justify-content-between gap-2"
          style={{ padding: "14px 18px", borderBottom: "1px solid var(--pt-border)" }}
        >
          <div className="position-relative" style={{ minWidth: 240, maxWidth: 320, flex: 1 }}>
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
              style={{ paddingLeft: 32 }}
              placeholder="Search drafts..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="d-flex flex-wrap gap-2">
            <select
              className="form-select form-select-sm"
              style={{ width: "auto" }}
              value={difficulty}
              onChange={(e) => {
                setDifficulty(e.target.value);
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
              value={ordering}
              onChange={(e) => {
                setOrdering(e.target.value);
                setPage(1);
              }}
            >
              <option value="-updated_at">Recently Updated</option>
              <option value="updated_at">Oldest Updated</option>
              <option value="question_code">Question ID</option>
            </select>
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
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Difficulty</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Last Updated</th>
                <th className="text-end" style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)", paddingRight: 18 }}>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} style={{ padding: 18 }}>
                    <Skeleton width="100%" height={22} />
                  </td>
                </tr>
              ) : drafts.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: 28 }}>
                    <EmptyState
                      icon={<FileEdit size={22} aria-hidden="true" />}
                      title="No draft questions"
                      description="Draft items you create or duplicate will appear here until submitted for review."
                    />
                  </td>
                </tr>
              ) : (
                drafts.map((q) => (
                  <tr key={q.id} style={{ borderColor: "var(--pt-border)" }}>
                    <td style={{ padding: "12px 18px", fontFamily: "monospace", fontSize: 12.5, color: "var(--pt-text-secondary)" }}>
                      {q.question_code}
                    </td>
                    <td style={{ fontSize: 13.5, maxWidth: 380 }}>
                      <div className="text-truncate">{q.stem_preview || "—"}</div>
                    </td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)" }}>
                      {q.difficulty_label || "—"}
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
                          title="Edit draft"
                          aria-label={`Edit ${q.question_code}`}
                        >
                          <Pencil size={14} aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          className="pt-icon-btn"
                          style={{ width: 32, height: 32 }}
                          title="Duplicate draft"
                          aria-label={`Duplicate ${q.question_code}`}
                          onClick={() => handleDuplicate(q)}
                        >
                          <Copy size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1 ms-1"
                          style={{
                            background: "var(--pt-primary)",
                            borderColor: "var(--pt-primary)",
                            fontSize: 12,
                          }}
                          disabled={submittingId === q.id}
                          onClick={() => handleSubmitReview(q)}
                        >
                          <Send size={12} aria-hidden="true" />
                          {submittingId === q.id ? "Sending..." : "Submit"}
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
            Showing {drafts.length} of {totalCount} draft{totalCount === 1 ? "" : "s"}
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
    </div>
  );
}
