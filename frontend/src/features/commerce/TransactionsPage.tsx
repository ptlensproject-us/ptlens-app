import { useCallback, useEffect, useState } from "react";
import { CreditCard, RefreshCw } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { apiClient, extractApiErrorMessage } from "../../services/api";

interface PaymentRow {
  id: string;
  candidate_email: string;
  product_code: string;
  product_name: string;
  coupon_code: string | null;
  amount_total: string;
  currency: string;
  status: string;
  provider: string;
  created_at: string;
}

export function TransactionsPage() {
  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revenue, setRevenue] = useState("0.00");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [payRes, aggRes] = await Promise.all([
        apiClient.get<{ results: PaymentRow[] }>("/admin/payments/"),
        apiClient.get<{ total_revenue: string }>("/admin/analytics/commerce/").catch(() => ({ data: { total_revenue: "0.00" } })),
      ]);
      setRows(payRes.data.results);
      setRevenue(aggRes.data.total_revenue);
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
          <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>Transactions</h1>
          <p className="pt-caption mt-1 mb-0">Verified payment orders, discounts, and webhook settlement statuses.</p>
        </div>
        <button type="button" className="pt-btn pt-btn-secondary pt-btn-sm" onClick={load} disabled={loading}>
          <RefreshCw size={14} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {error && <div role="alert" className="pt-error-summary">{error}</div>}

      <div className="row g-3">
        <div className="col-sm-6 col-lg-3">
          <div className="pt-kpi-card">
            <div className="pt-card-title" style={{ fontSize: 13 }}>Total Revenue (Succeeded)</div>
            <div className="pt-kpi-number">${revenue}</div>
          </div>
        </div>
        <div className="col-sm-6 col-lg-3">
          <div className="pt-kpi-card">
            <div className="pt-card-title" style={{ fontSize: 13 }}>Recorded Orders</div>
            <div className="pt-kpi-number">{loading ? "—" : rows.length}</div>
          </div>
        </div>
      </div>

      <div className="pt-card p-0 overflow-hidden">
        <div className="table-responsive">
          <table className="pt-table">
            <thead>
              <tr>
                <th>Candidate</th>
                <th>Product</th>
                <th>Coupon</th>
                <th>Total</th>
                <th>Status</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6}><Skeleton height={32} /></td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={6}><EmptyState icon={<CreditCard size={20} />} title="No transactions yet" description="Payment orders created via candidate checkout will appear here." /></td></tr>
              ) : (
                rows.map((o) => (
                  <tr key={o.id}>
                    <td style={{ fontSize: 13 }}>{o.candidate_email}</td>
                    <td>{o.product_name}</td>
                    <td className="pt-mono" style={{ fontSize: 12 }}>{o.coupon_code || "—"}</td>
                    <td className="pt-tabular" style={{ fontWeight: 600 }}>{o.currency} {o.amount_total}</td>
                    <td>
                      <span className={`pt-pill ${o.status === "SUCCESS" ? "pt-pill-success" : o.status === "FAILED" || o.status === "REFUNDED" ? "pt-pill-danger" : "pt-pill-warning"}`}>
                        {o.status}
                      </span>
                    </td>
                    <td className="pt-tabular" style={{ fontSize: 12, color: "var(--pt-text-secondary)" }}>
                      {new Date(o.created_at).toLocaleString()}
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
