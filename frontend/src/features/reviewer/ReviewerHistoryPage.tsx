import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, FileText, Search } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { reviewerService } from "../../services/endpoints";
import type { ReviewerDecisionItem } from "../../types";

export function ReviewerHistoryPage() {
  const [items, setItems] = useState<ReviewerDecisionItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [decision, setDecision] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await reviewerService.listHistory({
        decision: decision || undefined,
        search: search.trim() || undefined,
        page,
      });
      setItems(res.results);
      setTotalCount(res.count);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [decision, search, page]);

  useEffect(() => {
    const t = window.setTimeout(load, 200);
    return () => window.clearTimeout(t);
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(totalCount / 20));

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div>
        <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>
          Review History
        </h1>
        <p className="pt-caption mt-1 mb-0">
          Immutable, read-only audit history of question submissions, approvals, and revision requests.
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
              placeholder="Search question ID, comment, or reviewer..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            className="form-select form-select-sm"
            style={{ width: "auto" }}
            value={decision}
            onChange={(e) => {
              setDecision(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Actions</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Returned</option>
            <option value="SUBMITTED">Submitted</option>
          </select>
        </div>

        <div className="table-responsive">
          <table className="table mb-0 align-middle">
            <thead>
              <tr style={{ background: "var(--pt-surface-secondary)" }}>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)", padding: "12px 18px" }}>Question ID</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Version</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Decision</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Reviewer / Actor</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Comments</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Date</th>
                <th className="text-end" style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)", paddingRight: 18 }}>View</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={{ padding: 18 }}><Skeleton width="100%" height={22} /></td></tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: 28 }}>
                    <EmptyState
                      icon={<FileText size={22} aria-hidden="true" />}
                      title="No review history"
                      description="Editorial submissions and review decisions will appear here."
                    />
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} style={{ borderColor: "var(--pt-border)" }}>
                    <td style={{ padding: "12px 18px", fontFamily: "monospace", fontSize: 12.5 }}>{item.question_code}</td>
                    <td style={{ fontSize: 13 }}>v{item.version_number}</td>
                    <td>
                      <span
                        style={{
                          background:
                            item.action === "APPROVED"
                              ? "var(--pt-success-bg)"
                              : item.action === "REJECTED"
                                ? "var(--pt-danger-bg)"
                                : "var(--pt-primary-soft)",
                          color:
                            item.action === "APPROVED"
                              ? "var(--pt-success)"
                              : item.action === "REJECTED"
                                ? "var(--pt-danger)"
                                : "var(--pt-primary-deep)",
                          padding: "3px 10px",
                          borderRadius: 999,
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        {item.action}
                      </span>
                    </td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)" }}>{item.reviewer_email || "System"}</td>
                    <td style={{ fontSize: 13, maxWidth: 280 }}><div className="text-truncate">{item.comment || "—"}</div></td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)", whiteSpace: "nowrap" }}>
                      {new Date(item.created_at).toLocaleDateString()}
                    </td>
                    <td className="text-end" style={{ paddingRight: 18 }}>
                      <Link to={`/app/reviewer/reviews/${item.question_id}`} className="btn btn-sm btn-outline-secondary">
                        Inspect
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
