import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, ClipboardCheck, Search } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { reviewerService } from "../../services/endpoints";
import type { ReviewerQueueItem } from "../../types";

export function ReviewerPendingPage() {
  const [items, setItems] = useState<ReviewerQueueItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [ordering, setOrdering] = useState("-updated_at");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await reviewerService.listPending({
        search: search.trim() || undefined,
        difficulty: difficulty || undefined,
        ordering,
        page,
      });
      setItems(res.results);
      setTotalCount(res.count);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, difficulty, ordering, page]);

  useEffect(() => {
    const t = window.setTimeout(load, 200);
    return () => window.clearTimeout(t);
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(totalCount / 20));

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div>
        <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>
          Pending Reviews
        </h1>
        <p className="pt-caption mt-1 mb-0">
          Questions submitted by Content Editors awaiting quality review and approval.
        </p>
      </div>

      {error && <div role="alert" className="pt-error-summary">{error}</div>}

      <div className="pt-card p-0 overflow-hidden">
        <div
          className="d-flex flex-wrap align-items-center justify-content-between gap-2"
          style={{ padding: "14px 18px", borderBottom: "1px solid var(--pt-border)" }}
        >
          <div className="position-relative" style={{ minWidth: 240, maxWidth: 340, flex: 1 }}>
            <Search
              size={15}
              style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--pt-text-muted)" }}
              aria-hidden="true"
            />
            <input
              type="text"
              className="form-control form-control-sm"
              style={{ paddingLeft: 32 }}
              placeholder="Search by question ID, stem, or editor..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="d-flex gap-2">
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
              <option value="-updated_at">Newest First</option>
              <option value="updated_at">Oldest First</option>
              <option value="question_code">Question ID</option>
            </select>
          </div>
        </div>

        <div className="table-responsive">
          <table className="table mb-0 align-middle">
            <thead>
              <tr style={{ background: "var(--pt-surface-secondary)" }}>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)", padding: "12px 18px" }}>Question ID</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Preview</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Subject</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Difficulty</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Submitted By</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Version</th>
                <th className="text-end" style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)", paddingRight: 18 }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={{ padding: 18 }}><Skeleton width="100%" height={22} /></td></tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: 28 }}>
                    <EmptyState
                      icon={<ClipboardCheck size={22} aria-hidden="true" />}
                      title="No pending reviews"
                      description="Submitted questions from Content Editors will appear here."
                    />
                  </td>
                </tr>
              ) : (
                items.map((q) => (
                  <tr key={q.id} style={{ borderColor: "var(--pt-border)" }}>
                    <td style={{ padding: "12px 18px", fontFamily: "monospace", fontSize: 12.5 }}>{q.question_code}</td>
                    <td style={{ fontSize: 13.5, maxWidth: 320 }}><div className="text-truncate">{q.stem_preview || "—"}</div></td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)" }}>{q.subject || "—"}</td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)" }}>{q.difficulty_label || "—"}</td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)" }}>{q.submitted_by}</td>
                    <td style={{ fontSize: 13 }}>v{q.version_number}</td>
                    <td className="text-end" style={{ paddingRight: 18 }}>
                      <Link
                        to={`/app/reviewer/reviews/${q.id}`}
                        className="btn btn-sm btn-primary text-decoration-none"
                        style={{ background: "var(--pt-primary)", borderColor: "var(--pt-primary)", fontSize: 12 }}
                      >
                        Open Review
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="d-flex justify-content-between align-items-center" style={{ padding: "12px 18px", borderTop: "1px solid var(--pt-border)" }}>
          <span className="pt-caption">Showing {items.length} of {totalCount}</span>
          <div className="d-flex align-items-center gap-2">
            <button type="button" className="btn btn-sm btn-outline-secondary" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              <ChevronLeft size={14} aria-hidden="true" /> Prev
            </button>
            <span className="pt-caption">Page {page} of {totalPages}</span>
            <button type="button" className="btn btn-sm btn-outline-secondary" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
              Next <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
