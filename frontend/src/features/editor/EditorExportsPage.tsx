import { useState } from "react";
import { Download, ShieldCheck } from "lucide-react";
import { useToast } from "../../app/ToastContext";
import { extractApiErrorMessage } from "../../services/api";
import { questionsService } from "../../services/endpoints";

const EXPORT_OPTIONS = [
  { status: "", label: "All Permitted Questions", filename: "ptlens_questions_all.csv" },
  { status: "DRAFT", label: "Draft Questions Only", filename: "ptlens_questions_drafts.csv" },
  { status: "REVIEW", label: "Submitted for Review", filename: "ptlens_questions_review.csv" },
  { status: "APPROVED", label: "Approved Questions", filename: "ptlens_questions_approved.csv" },
  { status: "RETIRED", label: "Retired Questions", filename: "ptlens_questions_retired.csv" },
];

export function EditorExportsPage() {
  const { showToast } = useToast();
  const [selectedStatus, setSelectedStatus] = useState("");
  const [downloading, setDownloading] = useState(false);

  async function handleExport() {
    const option = EXPORT_OPTIONS.find((o) => o.status === selectedStatus) || EXPORT_OPTIONS[0];
    setDownloading(true);
    try {
      const qs = option.status ? `?status=${encodeURIComponent(option.status)}` : "";
      await questionsService.downloadCsv(`/questions/export/${qs}`, option.filename);
      showToast(`Exported ${option.filename}.`, "success");
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div>
        <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>
          Exports
        </h1>
        <p className="pt-caption mt-1 mb-0">
          Download authorized question-bank CSV exports filtered by lifecycle status.
        </p>
      </div>

      <div className="pt-card d-flex flex-column" style={{ gap: 16, maxWidth: 640 }}>
        <h2 className="pt-section-title mb-0" style={{ fontSize: 17 }}>
          Export Question Data
        </h2>

        <div>
          <label className="form-label small fw-medium mb-1" htmlFor="export-scope">
            Export Scope
          </label>
          <select
            id="export-scope"
            className="form-select form-select-sm"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
          >
            {EXPORT_OPTIONS.map((opt) => (
              <option key={opt.status || "ALL"} value={opt.status}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div
          className="d-flex align-items-start gap-2 p-3 rounded small"
          style={{ background: "var(--pt-surface-secondary)", color: "var(--pt-text-secondary)" }}
        >
          <ShieldCheck size={16} style={{ color: "var(--pt-primary)", flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <span>
            Exports are strictly enforced by server-side RBAC. Confidential diagnostic configurations,
            scoring thresholds, and candidate records are never included.
          </span>
        </div>

        <div>
          <button
            type="button"
            className="btn btn-primary d-inline-flex align-items-center gap-2"
            style={{
              background: "var(--pt-primary)",
              borderColor: "var(--pt-primary)",
              borderRadius: "var(--pt-radius-sm)",
              fontSize: 13.5,
              fontWeight: 500,
            }}
            disabled={downloading}
            onClick={handleExport}
          >
            <Download size={15} aria-hidden="true" />
            {downloading ? "Preparing CSV..." : "Download CSV Export"}
          </button>
        </div>
      </div>
    </div>
  );
}
