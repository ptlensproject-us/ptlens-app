import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useToast } from "../../app/ToastContext";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { supportService } from "../../services/endpoints";

export function SupportAttemptDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();
  const [data, setData] = useState<Awaited<ReturnType<typeof supportService.getAttempt>> | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await supportService.getAttempt(id);
      setData(res);
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return <div className="pt-card"><Skeleton width="100%" height={140} /></div>;
  }
  if (!data) return <div className="pt-error-summary">Attempt not found.</div>;

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div className="d-flex align-items-center gap-3">
        <Link to="/app/support/attempts" className="pt-icon-btn" aria-label="Back to attempts">
          <ArrowLeft size={16} aria-hidden="true" />
        </Link>
        <div>
          <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>{data.assessment_title}</h1>
          <p className="pt-caption mb-0">{data.candidate_email} · Attempt #{data.attempt_number}</p>
        </div>
      </div>

      <div className="pt-card">
        <dl className="row mb-0" style={{ fontSize: 13.5, rowGap: 10 }}>
          <dt className="col-sm-3 text-muted">Status</dt>
          <dd className="col-sm-9 mb-0">{data.status}</dd>
          <dt className="col-sm-3 text-muted">Started At</dt>
          <dd className="col-sm-9 mb-0">{new Date(data.started_at).toLocaleString()}</dd>
          <dt className="col-sm-3 text-muted">Submitted At</dt>
          <dd className="col-sm-9 mb-0">{data.submitted_at ? new Date(data.submitted_at).toLocaleString() : "—"}</dd>
          <dt className="col-sm-3 text-muted">Last Saved Response</dt>
          <dd className="col-sm-9 mb-0">{data.last_saved_at ? new Date(data.last_saved_at).toLocaleString() : "None"}</dd>
          <dt className="col-sm-3 text-muted">Saved Responses</dt>
          <dd className="col-sm-9 mb-0">{data.saved_response_count}</dd>
          <dt className="col-sm-3 text-muted">Resume Eligible</dt>
          <dd className="col-sm-9 mb-0">{data.resume_eligible ? "Yes" : "No"}</dd>
        </dl>
      </div>

      <div className="pt-card p-0 overflow-hidden">
        <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--pt-border)" }}>
          <h2 className="pt-section-title mb-0" style={{ fontSize: 17 }}>Immutable Event Timeline</h2>
        </div>
        <div className="table-responsive">
          <table className="table mb-0 align-middle">
            <thead>
              <tr style={{ background: "var(--pt-surface-secondary)" }}>
                <th style={{ padding: "12px 18px", fontSize: 12 }}>Seq</th>
                <th style={{ fontSize: 12 }}>Event Type</th>
                <th style={{ fontSize: 12 }}>Client Time</th>
                <th style={{ fontSize: 12 }}>Server Received</th>
              </tr>
            </thead>
            <tbody>
              {data.events.length === 0 ? (
                <tr><td colSpan={4} className="text-center py-4 pt-caption">No events captured for this attempt.</td></tr>
              ) : (
                data.events.map((ev) => (
                  <tr key={ev.id}>
                    <td style={{ padding: "10px 18px", fontSize: 12.5 }}>#{ev.sequence_number}</td>
                    <td style={{ fontSize: 12.5, fontFamily: "monospace" }}>{ev.event_type}</td>
                    <td style={{ fontSize: 12.5 }}>{new Date(ev.client_timestamp).toLocaleString()}</td>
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
