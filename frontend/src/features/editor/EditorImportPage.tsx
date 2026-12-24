import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { useToast } from "../../app/ToastContext";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { questionsService } from "../../services/endpoints";

interface ImportHistoryItem {
  id: string;
  filename: string;
  file_format: string;
  total_rows: number;
  valid_rows: number;
  error_count: number;
  imported_rows?: number;
  status: string;
  created_at: string;
}

export function EditorImportPage() {
  const { showToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [preview, setPreview] = useState<{
    total_rows: number;
    valid_rows: number;
    error_count: number;
    errors: Array<{ row: number; errors: string[] }>;
  } | null>(null);

  const [history, setHistory] = useState<ImportHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const data = await questionsService.getImportHistory();
      setHistory(data);
    } catch {
      // Non-blocking
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  async function handlePreview() {
    if (!file) return;
    setPreviewing(true);
    try {
      const res = await questionsService.previewImport(file);
      setPreview(res);
      showToast(`Validated ${res.total_rows} row(s).`, "success");
      await loadHistory();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setPreviewing(false);
    }
  }

  async function handleCommit() {
    if (!file) return;
    setCommitting(true);
    try {
      const res = await questionsService.commitImport(file);
      showToast(`Imported ${res.imported_rows} draft question(s).`, "success");
      setFile(null);
      setPreview(null);
      await loadHistory();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setCommitting(false);
    }
  }

  function downloadErrorReport() {
    if (!preview || preview.errors.length === 0) return;
    const lines = ["row,errors"];
    for (const err of preview.errors) {
      lines.push(`${err.row},"${err.errors.join(" | ").replace(/"/g, '""')}"`);
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ptlens_import_errors.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  }

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div className="d-flex flex-wrap align-items-start justify-content-between gap-3">
        <div>
          <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>
            Bulk Import
          </h1>
          <p className="pt-caption mt-1 mb-0">
            Download the template, validate CSV/XLSX rows, and import valid questions as drafts.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-outline-secondary d-inline-flex align-items-center gap-2"
          style={{ borderRadius: "var(--pt-radius-sm)", fontSize: 13.5 }}
          onClick={() =>
            questionsService.downloadCsv("/questions/import-template/", "ptlens_questions_template.csv")
          }
        >
          <Download size={15} aria-hidden="true" />
          Download CSV Template
        </button>
      </div>

      {/* Upload & Validate Card */}
      <div className="pt-card d-flex flex-column" style={{ gap: 16 }}>
        <h2 className="pt-section-title mb-0" style={{ fontSize: 17 }}>
          Import Wizard
        </h2>

        <div className="d-flex flex-wrap align-items-center gap-3">
          <input
            type="file"
            className="form-control form-control-sm"
            style={{ maxWidth: 360 }}
            accept=".csv,.xlsx"
            onChange={(e) => {
              setFile(e.target.files?.[0] || null);
              setPreview(null);
            }}
          />
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-2"
            disabled={!file || previewing}
            onClick={handlePreview}
          >
            <Upload size={14} aria-hidden="true" />
            {previewing ? "Validating..." : "Preview & Validate"}
          </button>
        </div>

        {preview && (
          <div
            className="p-3 rounded"
            style={{ background: "var(--pt-surface-secondary)", border: "1px solid var(--pt-border)" }}
          >
            <div className="row g-2 mb-3">
              <div className="col-sm-4">
                <div className="pt-caption">Total Rows</div>
                <div className="fw-bold fs-5">{preview.total_rows}</div>
              </div>
              <div className="col-sm-4">
                <div className="pt-caption">Valid Rows</div>
                <div className="fw-bold fs-5" style={{ color: "var(--pt-success)" }}>
                  {preview.valid_rows}
                </div>
              </div>
              <div className="col-sm-4">
                <div className="pt-caption">Errors</div>
                <div className="fw-bold fs-5" style={{ color: preview.error_count > 0 ? "var(--pt-danger)" : "var(--pt-text-primary)" }}>
                  {preview.error_count}
                </div>
              </div>
            </div>

            {preview.errors.length > 0 && (
              <div className="mb-3">
                <div className="d-flex align-items-center justify-content-between mb-2">
                  <span className="small fw-semibold" style={{ color: "var(--pt-danger)" }}>
                    Validation Errors
                  </span>
                  <button type="button" className="btn btn-sm btn-outline-secondary" onClick={downloadErrorReport}>
                    Download Error Report
                  </button>
                </div>
                <div className="d-flex flex-column gap-1" style={{ maxHeight: 180, overflowY: "auto" }}>
                  {preview.errors.map((err, idx) => (
                    <div key={idx} className="small p-2 rounded bg-white border">
                      <strong>Row {err.row}:</strong> {err.errors.join("; ")}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary btn-sm d-inline-flex align-items-center gap-2"
              style={{ background: "var(--pt-primary)", borderColor: "var(--pt-primary)" }}
              disabled={preview.error_count > 0 || preview.valid_rows === 0 || committing}
              onClick={handleCommit}
            >
              <CheckCircle2 size={14} aria-hidden="true" />
              {committing ? "Importing..." : `Confirm Import (${preview.valid_rows} Drafts)`}
            </button>
          </div>
        )}
      </div>

      {/* Import History */}
      <div className="pt-card p-0 overflow-hidden">
        <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--pt-border)" }}>
          <h2 className="pt-section-title mb-0" style={{ fontSize: 17 }}>
            Import History
          </h2>
        </div>
        <div className="table-responsive">
          <table className="table mb-0 align-middle">
            <thead>
              <tr style={{ background: "var(--pt-surface-secondary)" }}>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)", padding: "12px 18px" }}>
                  Filename
                </th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Format</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Total</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Valid</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Errors</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Status</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Uploaded</th>
              </tr>
            </thead>
            <tbody>
              {historyLoading ? (
                <tr>
                  <td colSpan={7} style={{ padding: 18 }}>
                    <Skeleton width="100%" height={20} />
                  </td>
                </tr>
              ) : history.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: 28 }}>
                    <EmptyState
                      icon={<FileSpreadsheet size={22} aria-hidden="true" />}
                      title="No import jobs yet"
                      description="Upload a CSV or XLSX file above to preview and import questions as drafts."
                    />
                  </td>
                </tr>
              ) : (
                history.map((job) => (
                  <tr key={job.id} style={{ borderColor: "var(--pt-border)" }}>
                    <td style={{ padding: "12px 18px", fontSize: 13.5, fontWeight: 500 }}>{job.filename}</td>
                    <td style={{ fontSize: 12.5, textTransform: "uppercase", color: "var(--pt-text-secondary)" }}>
                      {job.file_format}
                    </td>
                    <td style={{ fontSize: 13 }}>{job.total_rows}</td>
                    <td style={{ fontSize: 13, color: "var(--pt-success)" }}>{job.valid_rows}</td>
                    <td style={{ fontSize: 13, color: job.error_count > 0 ? "var(--pt-danger)" : "var(--pt-text-secondary)" }}>
                      {job.error_count}
                    </td>
                    <td>
                      <span className="pt-pill pt-pill-accent" style={{ fontSize: 11.5 }}>{job.status}</span>
                    </td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)", whiteSpace: "nowrap" }}>
                      {new Date(job.created_at).toLocaleDateString()}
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
