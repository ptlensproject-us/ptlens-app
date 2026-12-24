import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ClipboardCheck } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { reviewerService } from "../../services/endpoints";
import type { ReviewerDecisionItem } from "../../types";

type TabType = "ALL" | "APPROVED" | "RETURNED";

export function ReviewerMyReviewsPage() {
  const [tab, setTab] = useState<TabType>("ALL");
  const [items, setItems] = useState<ReviewerDecisionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await reviewerService.listMyReviews(tab);
      setItems(res.results);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div>
        <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>
          My Reviews
        </h1>
        <p className="pt-caption mt-1 mb-0">
          Review decisions completed under your reviewer account.
        </p>
      </div>

      {error && <div role="alert" className="pt-error-summary">{error}</div>}

      <div className="d-flex flex-wrap gap-2">
        {(
          [
            { key: "ALL", label: "All Decisions" },
            { key: "APPROVED", label: "Approved" },
            { key: "RETURNED", label: "Returned for Revision" },
          ] as Array<{ key: TabType; label: string }>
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
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)", padding: "12px 18px" }}>Question ID</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Version</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Decision</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Comments</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Decision Date</th>
                <th className="text-end" style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)", paddingRight: 18 }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} style={{ padding: 18 }}><Skeleton width="100%" height={22} /></td></tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: 28 }}>
                    <EmptyState
                      icon={<ClipboardCheck size={22} aria-hidden="true" />}
                      title="No reviews recorded"
                      description="Your approved and returned question decisions will appear here."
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
                          background: item.action === "APPROVED" ? "var(--pt-success-bg)" : "var(--pt-danger-bg)",
                          color: item.action === "APPROVED" ? "var(--pt-success)" : "var(--pt-danger)",
                          padding: "3px 10px",
                          borderRadius: 999,
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        {item.action === "APPROVED" ? "Approved" : "Returned"}
                      </span>
                    </td>
                    <td style={{ fontSize: 13, maxWidth: 320 }}><div className="text-truncate">{item.comment || "—"}</div></td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)", whiteSpace: "nowrap" }}>
                      {new Date(item.created_at).toLocaleDateString()}
                    </td>
                    <td className="text-end" style={{ paddingRight: 18 }}>
                      <Link to={`/app/reviewer/reviews/${item.question_id}`} className="btn btn-sm btn-outline-secondary">
                        View
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
