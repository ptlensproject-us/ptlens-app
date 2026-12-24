import { useEffect, useState } from "react";
import { CreditCard } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { candidatePortalService } from "../../services/endpoints";

export function CandidatePaymentHistoryPage() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof candidatePortalService.getPurchases>>["results"]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    candidatePortalService
      .getPurchases()
      .then((res) => {
        if (active) setRows(res.results || []);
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
        <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>Payment History</h1>
        <p className="pt-caption mt-1 mb-0">
          Your completed, pending, and refunded assessment purchase transactions.
        </p>
      </div>

      {error && <div role="alert" className="pt-error-summary">{error}</div>}

      <div className="pt-card p-0 overflow-hidden">
        <div className="table-responsive">
          <table className="table mb-0 align-middle">
            <thead>
              <tr style={{ background: "var(--pt-surface-secondary)" }}>
                <th style={{ padding: "12px 18px", fontSize: 12 }}>Reference</th>
                <th style={{ fontSize: 12 }}>Product</th>
                <th style={{ fontSize: 12 }}>Amount</th>
                <th style={{ fontSize: 12 }}>Status</th>
                <th style={{ fontSize: 12 }}>Date</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} style={{ padding: 18 }}><Skeleton width="100%" height={22} /></td></tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: 28 }}>
                    <EmptyState
                      icon={<CreditCard size={22} aria-hidden="true" />}
                      title="No payment transactions yet"
                      description="Paid checkout orders will appear here. Free or manually assigned assessments appear under My Products & Access."
                    />
                  </td>
                </tr>
              ) : (
                rows.map((p) => (
                  <tr key={p.id} style={{ borderColor: "var(--pt-border)" }}>
                    <td style={{ padding: "12px 18px", fontFamily: "monospace", fontSize: 12.5 }}>
                      {p.provider_payment_id || p.id.slice(0, 8)}
                    </td>
                    <td style={{ fontSize: 13.5, fontWeight: 500 }}>{p.product_name || "Assessment Product"}</td>
                    <td style={{ fontSize: 13 }}>{p.currency} {p.amount_total}</td>
                    <td style={{ fontSize: 13 }}>{p.status}</td>
                    <td style={{ fontSize: 13, whiteSpace: "nowrap" }}>{new Date(p.created_at).toLocaleDateString()}</td>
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
