import { useCallback, useEffect, useState } from "react";
import { FileText, Search } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { supportService } from "../../services/endpoints";

export function SupportActivityPage() {
  const [rows, setRows] = useState<
    Array<{
      id: string;
      user_email: string;
      attempt_id: string | null;
      event_type: string;
      sequence_number: number;
      client_timestamp: string;
      server_received_at: string;
    }>
  >([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await supportService.listActivity({ search: search.trim() || undefined });
      setRows(res.results);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = window.setTimeout(load, 200);
    return () => window.clearTimeout(t);
  }, [load]);

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div>
        <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>Activity & Events</h1>
        <p className="pt-caption mt-1 mb-0">
          Read-only, immutable examination interaction events for troubleshooting.
        </p>
      </div>

      {error && <div role="alert" className="pt-error-summary">{error}</div>}

      <div className="pt-card p-0 overflow-hidden">
        <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--pt-border)" }}>
          <div className="position-relative" style={{ maxWidth: 340 }}>
            <Search size={15} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--pt-text-muted)" }} aria-hidden="true" />
            <input type="text" className="form-control form-control-sm" style={{ paddingLeft: 32 }} placeholder="Filter by candidate email..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>

        <div className="table-responsive">
          <table className="table mb-0 align-middle">
            <thead>
              <tr style={{ background: "var(--pt-surface-secondary)" }}>
                <th style={{ padding: "12px 18px", fontSize: 12 }}>Candidate</th>
                <th style={{ fontSize: 12 }}>Event Type</th>
                <th style={{ fontSize: 12 }}>Seq</th>
                <th style={{ fontSize: 12 }}>Server Received</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={4} style={{ padding: 18 }}><Skeleton width="100%" height={22} /></td></tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ padding: 28 }}>
                    <EmptyState icon={<FileText size={22} aria-hidden="true" />} title="No activity events" description="Captured examination telemetry events will appear here." />
                  </td>
                </tr>
              ) : (
                rows.map((ev) => (
                  <tr key={ev.id}>
                    <td style={{ padding: "12px 18px", fontSize: 13 }}>{ev.user_email}</td>
                    <td style={{ fontSize: 12.5, fontFamily: "monospace" }}>{ev.event_type}</td>
                    <td style={{ fontSize: 13 }}>#{ev.sequence_number}</td>
                    <td style={{ fontSize: 12.5 }}>{new Date(ev.server_received_at).toLocaleString()}</td>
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
