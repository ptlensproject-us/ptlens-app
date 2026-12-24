import { useCallback, useEffect, useState } from "react";
import { LifeBuoy } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { supportService, type SupportRequestItem } from "../../services/endpoints";

export function SupportRequestsPage() {
  const [rows, setRows] = useState<SupportRequestItem[]>([]);
  const [escalatedOnly, setEscalatedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await supportService.listRequests({
        escalated: escalatedOnly ? "true" : undefined,
      });
      setRows(res.results);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [escalatedOnly]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div>
          <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>Support Requests</h1>
          <p className="pt-caption mt-1 mb-0">
            Track candidate support notes and administrator escalations. Open a candidate profile to log a new request.
          </p>
        </div>
        <div className="form-check">
          <input id="esc-filter" type="checkbox" className="form-check-input" checked={escalatedOnly} onChange={(e) => setEscalatedOnly(e.target.checked)} />
          <label htmlFor="esc-filter" className="form-check-label small">Escalated only</label>
        </div>
      </div>

      {error && <div role="alert" className="pt-error-summary">{error}</div>}

      <div className="pt-card p-0 overflow-hidden">
        <div className="table-responsive">
          <table className="table mb-0 align-middle">
            <thead>
              <tr style={{ background: "var(--pt-surface-secondary)" }}>
                <th style={{ padding: "12px 18px", fontSize: 12 }}>Candidate</th>
                <th style={{ fontSize: 12 }}>Category</th>
                <th style={{ fontSize: 12 }}>Note</th>
                <th style={{ fontSize: 12 }}>Escalated</th>
                <th style={{ fontSize: 12 }}>Author</th>
                <th style={{ fontSize: 12 }}>Date</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} style={{ padding: 18 }}><Skeleton width="100%" height={22} /></td></tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: 28 }}>
                    <EmptyState icon={<LifeBuoy size={22} aria-hidden="true" />} title="No support requests" description="Requests logged on candidate profiles will appear here." />
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} style={{ borderColor: "var(--pt-border)" }}>
                    <td style={{ padding: "12px 18px", fontSize: 13 }}>{r.candidate_email}</td>
                    <td style={{ fontSize: 12.5 }}>{r.category}</td>
                    <td style={{ fontSize: 13, maxWidth: 320 }}><div className="text-truncate">{r.note}</div></td>
                    <td style={{ fontSize: 12.5, color: r.escalated_to_admin ? "var(--pt-danger)" : "var(--pt-text-secondary)" }}>
                      {r.escalated_to_admin ? "Yes" : "No"}
                    </td>
                    <td style={{ fontSize: 12.5 }}>{r.author_email || "Staff"}</td>
                    <td style={{ fontSize: 12.5, whiteSpace: "nowrap" }}>{new Date(r.created_at).toLocaleDateString()}</td>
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
