import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PlayCircle, Search } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { supportService, type SupportAttemptRow } from "../../services/endpoints";

export function SupportAttemptsPage() {
  const [rows, setRows] = useState<SupportAttemptRow[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await supportService.listAttempts({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      });
      setRows(res.results);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const t = window.setTimeout(load, 200);
    return () => window.clearTimeout(t);
  }, [load]);

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div>
        <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>Assessment Attempts</h1>
        <p className="pt-caption mt-1 mb-0">
          Read-only troubleshooting view for candidate attempts. Answer keys and diagnostic internals are never exposed.
        </p>
      </div>

      {error && <div role="alert" className="pt-error-summary">{error}</div>}

      <div className="pt-card p-0 overflow-hidden">
        <div className="d-flex flex-wrap justify-content-between gap-2" style={{ padding: "14px 18px", borderBottom: "1px solid var(--pt-border)" }}>
          <div className="position-relative" style={{ minWidth: 240, maxWidth: 360, flex: 1 }}>
            <Search size={15} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--pt-text-muted)" }} aria-hidden="true" />
            <input type="text" className="form-control form-control-sm" style={{ paddingLeft: 32 }} placeholder="Search email or assessment..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select className="form-select form-select-sm" style={{ width: "auto" }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="TIMED_OUT">Timed Out</option>
            <option value="VOIDED">Voided</option>
          </select>
        </div>

        <div className="table-responsive">
          <table className="table mb-0 align-middle">
            <thead>
              <tr style={{ background: "var(--pt-surface-secondary)" }}>
                <th style={{ padding: "12px 18px", fontSize: 12 }}>Candidate</th>
                <th style={{ fontSize: 12 }}>Assessment</th>
                <th style={{ fontSize: 12 }}>Attempt</th>
                <th style={{ fontSize: 12 }}>Status</th>
                <th style={{ fontSize: 12 }}>Resume Eligible</th>
                <th className="text-end" style={{ fontSize: 12, paddingRight: 18 }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} style={{ padding: 18 }}><Skeleton width="100%" height={22} /></td></tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: 28 }}>
                    <EmptyState icon={<PlayCircle size={22} aria-hidden="true" />} title="No attempts found" description="Candidate examination attempts will appear here." />
                  </td>
                </tr>
              ) : (
                rows.map((a) => (
                  <tr key={a.id} style={{ borderColor: "var(--pt-border)" }}>
                    <td style={{ padding: "12px 18px", fontSize: 13 }}>{a.candidate_email}</td>
                    <td style={{ fontSize: 13.5, fontWeight: 500 }}>{a.assessment_title}</td>
                    <td style={{ fontSize: 13 }}>#{a.attempt_number}</td>
                    <td style={{ fontSize: 13 }}>{a.status}</td>
                    <td style={{ fontSize: 13 }}>{a.resume_eligible ? "Yes" : "No"}</td>
                    <td className="text-end" style={{ paddingRight: 18 }}>
                      <Link to={`/app/support/attempts/${a.id}`} className="btn btn-sm btn-outline-secondary">Inspect</Link>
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
