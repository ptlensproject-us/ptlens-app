import { useEffect, useState } from "react";
import { FileText, RefreshCw } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { apiClient, extractApiErrorMessage } from "../../services/api";
import type { AuditLogEntry, PaginatedResponse } from "../../types";

export function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  async function load(targetPage = page) {
    setLoading(true);
    setError(null);
    try {
      const { data } = await apiClient.get<PaginatedResponse<AuditLogEntry>>("/audit-logs/", {
        params: { page: targetPage },
      });
      setLogs(data.results);
      setTotalCount(data.count);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div>
          <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>Audit Logs</h1>
          <p className="pt-caption mt-1 mb-0">
            Immutable append-only log of security and administrative actions stored in PostgreSQL.
          </p>
        </div>
        <button
          type="button"
          className="pt-btn pt-btn-secondary pt-btn-sm"
          onClick={() => load(page)}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="pt-error-summary">
          {error}
        </div>
      )}

      <div className="pt-card p-0 overflow-hidden">
        <div className="table-responsive">
          <table className="pt-table">
            <thead>
              <tr>
                <th>Action</th>
                <th>Entity</th>
                <th>Actor</th>
                <th>Reason</th>
                <th>Timestamp (UTC)</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td><Skeleton width={140} /></td>
                    <td><Skeleton width={90} /></td>
                    <td><Skeleton width={150} /></td>
                    <td><Skeleton width={140} /></td>
                    <td><Skeleton width={140} /></td>
                  </tr>
                ))
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <EmptyState
                      icon={<FileText size={20} />}
                      title="No audit events found"
                      description="Platform actions will appear here automatically."
                    />
                  </td>
                </tr>
              ) : (
                logs.map((entry) => (
                  <tr key={entry.id}>
                    <td>
                      <span className="pt-pill pt-pill-accent pt-mono" style={{ fontSize: 11 }}>
                        {entry.action}
                      </span>
                    </td>
                    <td style={{ color: "var(--pt-text-secondary)" }}>
                      {entry.entity_type}
                    </td>
                    <td style={{ fontSize: 13 }}>{entry.actor_email || "system"}</td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)" }}>
                      {entry.reason || "—"}
                    </td>
                    <td className="pt-mono" style={{ fontSize: 12, color: "var(--pt-text-muted)", whiteSpace: "nowrap" }}>
                      {new Date(entry.created_at).toISOString().replace("T", " ").slice(0, 19)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalCount > 25 && (
          <div
            className="d-flex align-items-center justify-content-between"
            style={{
              padding: "12px 20px",
              borderTop: "1px solid var(--pt-border)",
              fontSize: 13,
              color: "var(--pt-text-secondary)",
            }}
          >
            <span>
              Page {page} of {Math.ceil(totalCount / 25)} ({totalCount} events)
            </span>
            <div className="d-flex gap-2">
              <button
                type="button"
                className="pt-btn pt-btn-secondary pt-btn-sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <button
                type="button"
                className="pt-btn pt-btn-secondary pt-btn-sm"
                disabled={page * 25 >= totalCount}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
