import { useCallback, useEffect, useState } from "react";
import { CreditCard, Search } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { supportService, type SupportPaymentRow } from "../../services/endpoints";

export function SupportPaymentsPage() {
  const [rows, setRows] = useState<SupportPaymentRow[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await supportService.listPayments({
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
        <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>Payment & Access Diagnostics</h1>
        <p className="pt-caption mt-1 mb-0">
          Read-only investigation for payment confirmations and entitlement creation. Support cannot edit financial records.
        </p>
      </div>

      {error && <div role="alert" className="pt-error-summary">{error}</div>}

      <div className="pt-card p-0 overflow-hidden">
        <div className="d-flex flex-wrap justify-content-between gap-2" style={{ padding: "14px 18px", borderBottom: "1px solid var(--pt-border)" }}>
          <div className="position-relative" style={{ minWidth: 240, maxWidth: 360, flex: 1 }}>
            <Search size={15} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--pt-text-muted)" }} aria-hidden="true" />
            <input
              type="text"
              className="form-control form-control-sm"
              style={{ paddingLeft: 32 }}
              placeholder="Search email, payment ref, or product..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="form-select form-select-sm" style={{ width: "auto" }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Payment Statuses</option>
            <option value="SUCCESS">Success</option>
            <option value="PENDING">Pending</option>
            <option value="FAILED">Failed</option>
            <option value="REFUNDED">Refunded</option>
          </select>
        </div>

        <div className="table-responsive">
          <table className="table mb-0 align-middle">
            <thead>
              <tr style={{ background: "var(--pt-surface-secondary)" }}>
                <th style={{ padding: "12px 18px", fontSize: 12 }}>Candidate</th>
                <th style={{ fontSize: 12 }}>Product</th>
                <th style={{ fontSize: 12 }}>Amount</th>
                <th style={{ fontSize: 12 }}>Status</th>
                <th style={{ fontSize: 12 }}>Access Diagnosis</th>
                <th style={{ fontSize: 12 }}>Date</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} style={{ padding: 18 }}><Skeleton width="100%" height={22} /></td></tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: 28 }}>
                    <EmptyState icon={<CreditCard size={22} aria-hidden="true" />} title="No payment records" description="Payment orders matching your filter will appear here." />
                  </td>
                </tr>
              ) : (
                rows.map((p) => (
                  <tr key={p.id} style={{ borderColor: "var(--pt-border)" }}>
                    <td style={{ padding: "12px 18px", fontSize: 13 }}>{p.candidate_email}</td>
                    <td style={{ fontSize: 13.5, fontWeight: 500 }}>{p.product_name}</td>
                    <td style={{ fontSize: 13 }}>{p.currency} {p.amount_total}</td>
                    <td style={{ fontSize: 13 }}>{p.status}</td>
                    <td style={{ fontSize: 12.5, color: p.diagnosis.healthy ? "var(--pt-success)" : "var(--pt-danger)" }}>
                      {p.diagnosis.label}
                    </td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)", whiteSpace: "nowrap" }}>
                      {new Date(p.created_at).toLocaleDateString()}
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
