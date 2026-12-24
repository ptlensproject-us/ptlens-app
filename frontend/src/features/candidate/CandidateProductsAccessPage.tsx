import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { KeyRound } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { candidatePortalService } from "../../services/endpoints";

export function CandidateProductsAccessPage() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof candidatePortalService.getEntitlements>>["results"]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    candidatePortalService
      .getEntitlements()
      .then((res) => {
        if (active) setRows(res.results);
      })
      .catch((err) => {
        if (active) setError(extractApiErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div>
        <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>My Products & Access</h1>
        <p className="pt-caption mt-1 mb-0">
          Active, expired, and manually assigned assessment entitlements tied to your account.
        </p>
      </div>

      {error && <div role="alert" className="pt-error-summary">{error}</div>}

      <div className="pt-card p-0 overflow-hidden">
        <div className="table-responsive">
          <table className="table mb-0 align-middle">
            <thead>
              <tr style={{ background: "var(--pt-surface-secondary)" }}>
                <th style={{ padding: "12px 18px", fontSize: 12 }}>Assessment</th>
                <th style={{ fontSize: 12 }}>Product</th>
                <th style={{ fontSize: 12 }}>Source</th>
                <th style={{ fontSize: 12 }}>Status</th>
                <th style={{ fontSize: 12 }}>Attempts</th>
                <th style={{ fontSize: 12 }}>Valid Until</th>
                <th className="text-end" style={{ fontSize: 12, paddingRight: 18 }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={{ padding: 18 }}><Skeleton width="100%" height={22} /></td></tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: 28 }}>
                    <EmptyState
                      icon={<KeyRound size={22} aria-hidden="true" />}
                      title="No active entitlements"
                      description="Purchased or assigned assessments will appear here once granted."
                    />
                  </td>
                </tr>
              ) : (
                rows.map((e) => (
                  <tr key={e.id} style={{ borderColor: "var(--pt-border)" }}>
                    <td style={{ padding: "12px 18px" }}>
                      <div className="fw-medium small">{e.assessment_title}</div>
                      <div className="font-monospace pt-caption">{e.assessment_code}</div>
                    </td>
                    <td style={{ fontSize: 13 }}>{e.product_name || "Direct Access"}</td>
                    <td style={{ fontSize: 12.5 }}>{e.source}</td>
                    <td>
                      <span
                        style={{
                          background: e.status === "ACTIVE" ? "var(--pt-success-bg)" : "var(--pt-danger-bg)",
                          color: e.status === "ACTIVE" ? "var(--pt-success)" : "var(--pt-danger)",
                          padding: "3px 10px",
                          borderRadius: 999,
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        {e.status}
                      </span>
                    </td>
                    <td style={{ fontSize: 13 }}>{e.used_attempts} / {e.permitted_attempts} ({e.remaining_attempts} left)</td>
                    <td style={{ fontSize: 13, whiteSpace: "nowrap" }}>
                      {e.expires_at ? new Date(e.expires_at).toLocaleDateString() : "No expiry"}
                    </td>
                    <td className="text-end" style={{ paddingRight: 18 }}>
                      <Link to={`/app/assessments/${e.assessment_id}/instructions`} className="btn btn-sm btn-outline-secondary">
                        View Details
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
