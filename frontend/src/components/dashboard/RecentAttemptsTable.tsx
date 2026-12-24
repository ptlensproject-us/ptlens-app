import { Link } from "react-router-dom";
import { AlertCircle, ArrowRight, ArrowUpDown, ClipboardList, Search } from "lucide-react";
import type { RecentAttemptsResponse } from "../../types";
import { EmptyState } from "../ui/EmptyState";
import { Skeleton } from "../ui/Skeleton";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function RecentAttemptsTable({
  data,
  loading,
  error,
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  ordering,
  onOrderingToggle,
  page,
  onPageChange,
}: {
  data: RecentAttemptsResponse | null;
  loading: boolean;
  error: string | null;
  search: string;
  onSearchChange: (val: string) => void;
  statusFilter: string;
  onStatusFilterChange: (val: string) => void;
  ordering: string;
  onOrderingToggle: () => void;
  page: number;
  onPageChange: (next: number) => void;
}) {
  const pageSize = data?.page_size || 5;
  const totalPages = data ? Math.max(1, Math.ceil(data.count / pageSize)) : 1;

  return (
    <section className="pt-card p-0 overflow-hidden d-flex flex-column" aria-label="Recent Assessment Attempts">
      <div
        className="d-flex flex-wrap align-items-center justify-content-between gap-2"
        style={{ padding: "20px 24px 16px" }}
      >
        <div className="d-flex align-items-center gap-2">
          <h2 className="pt-section-title">Recent Assessment Attempts</h2>
          {data?.module_status === "events_only" && (
            <span className="pt-pill pt-pill-info" style={{ fontSize: 11 }}>
              Telemetry sessions
            </span>
          )}
        </div>
        <Link
          to="/app/attempts"
          className="d-inline-flex align-items-center gap-1"
          style={{
            fontSize: 13,
            fontWeight: 500,
            color: "var(--pt-primary)",
            textDecoration: "none",
          }}
        >
          <span>View All</span>
          <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>

      {/* Filter Toolbar */}
      <div
        className="d-flex flex-wrap align-items-center gap-2"
        style={{ padding: "0 24px 16px" }}
      >
        <div style={{ position: "relative", flex: "1 1 200px", maxWidth: 280 }}>
          <Search
            size={14}
            style={{
              position: "absolute",
              left: 11,
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--pt-text-muted)",
              pointerEvents: "none",
            }}
            aria-hidden="true"
          />
          <input
            type="search"
            className="pt-input"
            style={{ minHeight: 34, padding: "5px 10px 5px 32px", fontSize: 13 }}
            placeholder="Filter by candidate..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Filter recent attempts by candidate"
          />
        </div>

        <select
          className="pt-select pt-select-sm"
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="">All Statuses</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="COMPLETED">Completed</option>
        </select>

        <button
          type="button"
          className="pt-btn pt-btn-secondary pt-btn-sm"
          onClick={onOrderingToggle}
          title="Toggle date sort order"
        >
          <ArrowUpDown size={13} aria-hidden="true" />
          <span>{ordering === "-last_event_at" ? "Newest" : "Oldest"}</span>
        </button>
      </div>

      <div className="table-responsive">
        <table className="pt-table">
          <thead>
            <tr>
              <th>Candidate</th>
              <th>Assessment</th>
              <th>Score</th>
              <th>Status</th>
              <th>Last Activity</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <tr key={i}>
                  <td><Skeleton width={130} height={16} /></td>
                  <td><Skeleton width={140} height={16} /></td>
                  <td><Skeleton width={40} height={16} /></td>
                  <td><Skeleton width={80} height={22} borderRadius={999} /></td>
                  <td><Skeleton width={120} height={16} /></td>
                </tr>
              ))
            ) : error ? (
              <tr>
                <td colSpan={5}>
                  <EmptyState
                    icon={<AlertCircle size={20} />}
                    title="Unable to load attempts"
                    description={error}
                  />
                </td>
              </tr>
            ) : !data || data.results.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  <EmptyState
                    icon={<ClipboardList size={20} />}
                    title="No attempts recorded"
                    description={
                      statusFilter === "COMPLETED"
                        ? "Completed attempt scoring records are not yet available."
                        : "Assessment attempt sessions will appear here once candidates begin testing."
                    }
                  />
                </td>
              </tr>
            ) : (
              data.results.map((row) => (
                <tr key={row.attempt_id}>
                  <td>
                    <Link
                      to="/app/admin"
                      className="d-inline-flex align-items-center gap-2 text-decoration-none"
                      style={{ color: "var(--pt-text-primary)", fontWeight: 500 }}
                    >
                      <span
                        className="pt-avatar"
                        style={{ width: 32, height: 32, fontSize: 11 }}
                        aria-hidden="true"
                      >
                        {getInitials(row.candidate_name)}
                      </span>
                      <span>{row.candidate_name}</span>
                    </Link>
                  </td>
                  <td>
                    <Link
                      to="/app/assessments"
                      className="text-decoration-none"
                      style={{ color: "var(--pt-text-primary)" }}
                    >
                      {row.assessment_title}
                    </Link>
                    <div className="pt-caption" style={{ color: "var(--pt-text-muted)" }}>
                      {row.event_count} events
                    </div>
                  </td>
                  <td className="pt-tabular" style={{ fontWeight: 600 }}>
                    {row.score !== null ? `${row.score}%` : "—"}
                  </td>
                  <td>
                    <span
                      className={`pt-pill ${
                        row.status === "COMPLETED" ? "pt-pill-success" : "pt-pill-warning"
                      }`}
                    >
                      {row.status === "COMPLETED" ? "Completed" : "In Progress"}
                    </span>
                  </td>
                  <td className="pt-tabular" style={{ color: "var(--pt-text-secondary)", whiteSpace: "nowrap", fontSize: 13 }}>
                    {formatDateTime(row.completed_at || row.last_event_at)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {data && data.count > pageSize && (
        <div
          className="d-flex align-items-center justify-content-between"
          style={{
            padding: "12px 24px",
            borderTop: "1px solid var(--pt-border)",
            fontSize: 13,
            color: "var(--pt-text-secondary)",
          }}
        >
          <span>
            Page {page} of {totalPages} ({data.count} total)
          </span>
          <div className="d-flex gap-2">
            <button
              type="button"
              className="pt-btn pt-btn-secondary pt-btn-sm"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              className="pt-btn pt-btn-secondary pt-btn-sm"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
