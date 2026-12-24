import { useCallback, useEffect, useState } from "react";
import { KeyRound, RefreshCw } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { useToast } from "../../app/ToastContext";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { apiClient, extractApiErrorMessage } from "../../services/api";

interface EntitlementRow {
  id: string;
  candidate_email: string;
  assessment_code: string;
  assessment_title: string;
  source: string;
  status: string;
  permitted_attempts: number;
  expires_at: string | null;
}

export function EntitlementsPage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole("ADMINISTRATOR");
  const { showToast } = useToast();
  const [rows, setRows] = useState<EntitlementRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await apiClient.get<{ results: EntitlementRow[] }>("/admin/entitlements/");
      setRows(data.results);
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleRevoke(id: string) {
    const reason = window.prompt("Enter revocation reason:");
    if (!reason) return;
    try {
      await apiClient.post(`/admin/entitlements/${id}/revoke/`, { reason });
      showToast("Entitlement revoked.", "success");
      await load();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div>
          <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>Entitlements</h1>
          <p className="pt-caption mt-1 mb-0">Paid and manual assessment access grants enforced at attempt start.</p>
        </div>
        <button type="button" className="pt-btn pt-btn-secondary pt-btn-sm" onClick={load} disabled={loading}>
          <RefreshCw size={14} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      <div className="pt-card p-0 overflow-hidden">
        <div className="table-responsive">
          <table className="pt-table">
            <thead>
              <tr>
                <th>Candidate</th>
                <th>Assessment</th>
                <th>Source</th>
                <th>Attempts</th>
                <th>Status</th>
                <th>Expires</th>
                {isAdmin && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7}><Skeleton height={32} /></td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={7}><EmptyState icon={<KeyRound size={20} />} title="No entitlements recorded" description="Entitlements appear automatically after verified payment or manual admin grants." /></td></tr>
              ) : (
                rows.map((e) => (
                  <tr key={e.id}>
                    <td style={{ fontSize: 13 }}>{e.candidate_email}</td>
                    <td>{e.assessment_title} <span className="pt-caption pt-mono">({e.assessment_code})</span></td>
                    <td><span className="pt-pill">{e.source}</span></td>
                    <td className="pt-tabular">{e.permitted_attempts}</td>
                    <td><span className={`pt-pill ${e.status === "ACTIVE" ? "pt-pill-success" : "pt-pill-danger"}`}>{e.status}</span></td>
                    <td className="pt-tabular" style={{ fontSize: 12 }}>{e.expires_at ? new Date(e.expires_at).toLocaleDateString() : "Never"}</td>
                    {isAdmin && (
                      <td>
                        {e.status === "ACTIVE" && (
                          <button type="button" className="pt-btn pt-btn-ghost pt-btn-sm" style={{ color: "var(--pt-danger)" }} onClick={() => handleRevoke(e.id)}>
                            Revoke
                          </button>
                        )}
                      </td>
                    )}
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
