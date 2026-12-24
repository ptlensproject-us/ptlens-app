import { useCallback, useEffect, useState } from "react";
import { LifeBuoy, RefreshCw } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { apiClient, extractApiErrorMessage } from "../../services/api";

interface SupportNoteRow {
  id: string;
  candidate_email: string;
  author_email: string;
  category: string;
  note: string;
  escalated_to_admin: boolean;
  created_at: string;
}

export function SupportCenterPage() {
  const [notes, setNotes] = useState<SupportNoteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await apiClient.get<{ results: SupportNoteRow[] }>("/admin/support/notes/");
      setNotes(data.results);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div>
          <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>Support Center</h1>
          <p className="pt-caption mt-1 mb-0">Candidate troubleshooting notes and escalations (no diagnostic config exposed).</p>
        </div>
        <button type="button" className="pt-btn pt-btn-secondary pt-btn-sm" onClick={load} disabled={loading}>
          <RefreshCw size={14} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {error && <div role="alert" className="pt-error-summary">{error}</div>}

      <div className="pt-card p-0 overflow-hidden">
        <div className="table-responsive">
          <table className="pt-table">
            <thead>
              <tr><th>Candidate</th><th>Category</th><th>Note</th><th>Escalated</th><th>Author</th><th>Created</th></tr>
            </thead>
            <tbody>
              {notes.length === 0 ? (
                <tr><td colSpan={6}><EmptyState icon={<LifeBuoy size={20} />} title="No support notes yet" description="Support notes and escalations recorded for candidates will appear here." /></td></tr>
              ) : (
                notes.map((n) => (
                  <tr key={n.id}>
                    <td style={{ fontSize: 13 }}>{n.candidate_email}</td>
                    <td><span className="pt-pill">{n.category}</span></td>
                    <td style={{ fontSize: 13 }}>{n.note}</td>
                    <td>{n.escalated_to_admin ? <span className="pt-pill pt-pill-danger">Escalated</span> : "No"}</td>
                    <td style={{ fontSize: 12 }}>{n.author_email}</td>
                    <td className="pt-tabular" style={{ fontSize: 12 }}>{new Date(n.created_at).toLocaleString()}</td>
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
