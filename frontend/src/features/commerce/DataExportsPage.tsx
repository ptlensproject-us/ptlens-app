import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import { useToast } from "../../app/ToastContext";
import { apiClient, extractApiErrorMessage } from "../../services/api";

const EXPORT_TYPES = [
  { key: "candidates", label: "Candidates" },
  { key: "attempts", label: "Assessment Attempts" },
  { key: "responses", label: "Question Responses" },
  { key: "taxonomy", label: "Question-Tag Mappings" },
  { key: "events", label: "Assessment Event Telemetry" },
  { key: "payments", label: "Payment Transactions" },
  { key: "entitlements", label: "Entitlement Records" },
];

export function DataExportsPage() {
  const { showToast } = useToast();
  const [deIdentified, setDeIdentified] = useState(true);
  const [exporting, setExporting] = useState<string | null>(null);
  const [jobs, setJobs] = useState<Array<{ id: string; export_type: string; de_identified: boolean; row_count: number; created_at: string }>>([]);

  const loadJobs = useCallback(async () => {
    try {
      const { data } = await apiClient.get<{ results: typeof jobs }>("/admin/exports/");
      setJobs(data.results);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  async function handleExport(type: string) {
    setExporting(type);
    try {
      const res = await apiClient.post(
        "/admin/exports/",
        { export_type: type, de_identified: deIdentified },
        { responseType: "blob" }
      );
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `ptlens_${type}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showToast(`Exported ${type} CSV.`, "success");
      await loadJobs();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div>
          <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>Data &amp; Exports</h1>
          <p className="pt-caption mt-1 mb-0">Audited, permission-controlled CSV exports with optional de-identification.</p>
        </div>
        <label className="d-inline-flex align-items-center gap-2" style={{ fontSize: 13, cursor: "pointer" }}>
          <input type="checkbox" checked={deIdentified} onChange={(e) => setDeIdentified(e.target.checked)} />
          <span>De-identify personal emails</span>
        </label>
      </div>

      <div className="row g-3">
        {EXPORT_TYPES.map((item) => (
          <div key={item.key} className="col-sm-6 col-lg-4">
            <div className="pt-card d-flex align-items-center justify-content-between gap-2">
              <span style={{ fontWeight: 500, fontSize: 14 }}>{item.label}</span>
              <button
                type="button"
                className="pt-btn pt-btn-secondary pt-btn-sm"
                disabled={exporting === item.key}
                onClick={() => handleExport(item.key)}
              >
                <Download size={14} aria-hidden="true" />
                <span>{exporting === item.key ? "..." : "CSV"}</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {jobs.length > 0 && (
        <div className="pt-card p-0 overflow-hidden">
          <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--pt-border)", fontWeight: 600 }}>Recent Export Log</div>
          <div className="table-responsive">
            <table className="pt-table">
              <thead>
                <tr><th>Type</th><th>De-identified</th><th>Rows</th><th>Timestamp</th></tr>
              </thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id}>
                    <td className="pt-mono" style={{ fontSize: 12 }}>{j.export_type}</td>
                    <td>{j.de_identified ? "Yes" : "No"}</td>
                    <td className="pt-tabular">{j.row_count}</td>
                    <td className="pt-tabular" style={{ fontSize: 12 }}>{new Date(j.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
