import { useCallback, useEffect, useState } from "react";
import { Package, Plus } from "lucide-react";
import { useToast } from "../../app/ToastContext";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { apiClient, extractApiErrorMessage } from "../../services/api";

interface ProductRow {
  id: string;
  code: string;
  name: string;
  description: string;
  price: string;
  currency: string;
  access_duration_days: number | null;
  permitted_attempts: number;
  is_active: boolean;
  assessments: Array<{ id: string; code: string; title: string }>;
}

export function ProductsPage() {
  const { showToast } = useToast();
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [price, setPrice] = useState("49.00");
  const [currency, setCurrency] = useState("USD");
  const [attempts, setAttempts] = useState(1);
  const [durationDays, setDurationDays] = useState("90");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await apiClient.get<{ results: ProductRow[] }>("/admin/products/");
      setProducts(data.results);
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiClient.post("/admin/products/", {
        code: code.trim(),
        name: name.trim(),
        price,
        currency,
        permitted_attempts: attempts,
        access_duration_days: durationDays ? Number(durationDays) : null,
        is_active: true,
      });
      setCode("");
      setName("");
      setShowCreate(false);
      showToast("Product created.", "success");
      await load();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div>
          <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>Products &amp; Access</h1>
          <p className="pt-caption mt-1 mb-0">Manage commercial packages, pricing, duration, and assessment mappings.</p>
        </div>
        <button type="button" className="pt-btn pt-btn-primary pt-btn-sm" onClick={() => setShowCreate((v) => !v)}>
          <Plus size={14} aria-hidden="true" />
          <span>New Product</span>
        </button>
      </div>

      {showCreate && (
        <form onSubmit={handleCreate} className="pt-card row g-3">
          <div className="col-md-3">
            <label className="pt-label">Code</label>
            <input className="pt-input" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="PRO-01" />
          </div>
          <div className="col-md-5">
            <label className="pt-label">Product Name</label>
            <input className="pt-input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Licensure Practice Bundle" />
          </div>
          <div className="col-md-2">
            <label className="pt-label">Price</label>
            <input className="pt-input" required type="number" step="0.01" min="0" value={price} onChange={(e) => setPrice(e.target.value)} />
          </div>
          <div className="col-md-2">
            <label className="pt-label">Currency</label>
            <input className="pt-input" required value={currency} onChange={(e) => setCurrency(e.target.value)} />
          </div>
          <div className="col-md-3">
            <label className="pt-label">Permitted Attempts</label>
            <input className="pt-input" type="number" min="1" value={attempts} onChange={(e) => setAttempts(Number(e.target.value))} />
          </div>
          <div className="col-md-3">
            <label className="pt-label">Access Days (blank = unlimited)</label>
            <input className="pt-input" type="number" min="1" value={durationDays} onChange={(e) => setDurationDays(e.target.value)} />
          </div>
          <div className="col-12 d-flex justify-content-end gap-2">
            <button type="button" className="pt-btn pt-btn-secondary pt-btn-sm" onClick={() => setShowCreate(false)}>Cancel</button>
            <button type="submit" className="pt-btn pt-btn-primary pt-btn-sm">Create Product</button>
          </div>
        </form>
      )}

      <div className="pt-card p-0 overflow-hidden">
        <div className="table-responsive">
          <table className="pt-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Price</th>
                <th>Attempts</th>
                <th>Duration</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6}><Skeleton height={32} /></td></tr>
              ) : products.length === 0 ? (
                <tr><td colSpan={6}><EmptyState icon={<Package size={20} />} title="No products yet" description="Create your first commercial assessment product above." /></td></tr>
              ) : (
                products.map((p) => (
                  <tr key={p.id}>
                    <td className="pt-mono" style={{ fontSize: 12 }}>{p.code}</td>
                    <td style={{ fontWeight: 500 }}>{p.name}</td>
                    <td className="pt-tabular" style={{ fontWeight: 600 }}>{p.currency} {p.price}</td>
                    <td className="pt-tabular">{p.permitted_attempts}</td>
                    <td>{p.access_duration_days ? `${p.access_duration_days} days` : "Unlimited"}</td>
                    <td><span className={`pt-pill ${p.is_active ? "pt-pill-success" : ""}`}>{p.is_active ? "Active" : "Inactive"}</span></td>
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
