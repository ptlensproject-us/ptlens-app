import { useEffect, useState } from "react";
import { BarChart2, FileText } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { candidatePortalService } from "../../services/endpoints";

interface CandidateReportItem {
  id: string;
  attempt_id: string;
  assessment_code: string;
  assessment_title: string;
  attempt_number: number;
  report_version: number;
  generated_at: string;
  payload: Record<string, unknown>;
}

export function CandidateReportsPage() {
  const [reports, setReports] = useState<CandidateReportItem[]>([]);
  const [selected, setSelected] = useState<CandidateReportItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    candidatePortalService
      .getReports()
      .then((res) => {
        if (!active) return;
        setReports(res.results);
        if (res.results.length > 0) setSelected(res.results[0]);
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

  const overall = (selected?.payload?.overall_score ?? selected?.payload?.score) as
    | { raw_score?: number; max_score?: number; percentage?: number }
    | undefined;
  const dimensions = Array.isArray(selected?.payload?.dimensions)
    ? (selected?.payload?.dimensions as Array<{ label?: string; name?: string; percentage?: number; correct?: number; total?: number }>)
    : [];
  const findings = Array.isArray(selected?.payload?.findings)
    ? (selected?.payload?.findings as Array<{ category?: string; title?: string; description?: string }>)
    : [];

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div>
        <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>Diagnostic Reports</h1>
        <p className="pt-caption mt-1 mb-0">
          Released performance summaries and structured findings for your completed assessments.
        </p>
      </div>

      {error && <div role="alert" className="pt-error-summary">{error}</div>}

      {loading ? (
        <div className="pt-card"><Skeleton width="100%" height={120} /></div>
      ) : reports.length === 0 ? (
        <div className="pt-card">
          <EmptyState
            icon={<BarChart2 size={24} aria-hidden="true" />}
            title="No diagnostic reports released yet"
            description="Once you complete an assessment and scoring finishes, your structured report will appear here."
          />
        </div>
      ) : (
        <div className="row g-3">
          <div className="col-12 col-lg-4">
            <div className="pt-card d-flex flex-column gap-2">
              <h2 className="pt-section-title mb-1" style={{ fontSize: 16 }}>Released Reports</h2>
              {reports.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className="btn text-start border p-2"
                  style={{
                    borderRadius: "var(--pt-radius-sm)",
                    borderColor: selected?.id === r.id ? "var(--pt-primary)" : "var(--pt-border)",
                    background: selected?.id === r.id ? "var(--pt-primary-light)" : "var(--pt-surface)",
                  }}
                  onClick={() => setSelected(r)}
                >
                  <div className="small fw-semibold">{r.assessment_title}</div>
                  <div className="pt-caption">
                    Attempt #{r.attempt_number} · Report v{r.report_version}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="col-12 col-lg-8">
            {selected && (
              <div className="pt-card d-flex flex-column" style={{ gap: 18 }}>
                <div className="d-flex flex-wrap justify-content-between align-items-start gap-2">
                  <div>
                    <div className="font-monospace small text-muted">{selected.assessment_code}</div>
                    <h2 className="pt-section-title mb-1">{selected.assessment_title}</h2>
                    <div className="pt-caption">
                      Attempt #{selected.attempt_number} · Report v{selected.report_version} · Generated{" "}
                      {new Date(selected.generated_at).toLocaleString()}
                    </div>
                  </div>
                  <FileText size={20} style={{ color: "var(--pt-primary)" }} aria-hidden="true" />
                </div>

                {overall && (
                  <div className="p-3 rounded" style={{ background: "var(--pt-surface-hero)", border: "1px solid var(--pt-border)" }}>
                    <div className="pt-caption">Overall Measured Performance</div>
                    <div className="d-flex align-items-baseline gap-3 mt-1">
                      <span style={{ fontSize: 28, fontWeight: 700, color: "var(--pt-primary)" }}>
                        {overall.percentage ?? "—"}%
                      </span>
                      {overall.raw_score !== undefined && overall.max_score !== undefined && (
                        <span className="small text-muted">
                          ({overall.raw_score} / {overall.max_score} marks)
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {dimensions.length > 0 && (
                  <div>
                    <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Breakdown by Dimension</h3>
                    <div className="d-flex flex-column gap-2">
                      {dimensions.map((d, idx) => (
                        <div key={idx}>
                          <div className="d-flex justify-content-between small mb-1">
                            <span>{d.label || d.name || `Dimension ${idx + 1}`}</span>
                            <span className="text-muted">
                              {d.percentage !== undefined ? `${d.percentage}%` : ""}
                              {d.correct !== undefined && d.total !== undefined ? ` (${d.correct}/${d.total})` : ""}
                            </span>
                          </div>
                          <div style={{ height: 7, borderRadius: 999, background: "var(--pt-surface-secondary)", overflow: "hidden" }}>
                            <div style={{ width: `${Math.min(100, d.percentage ?? 0)}%`, height: "100%", background: "var(--pt-chart-purple)" }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {findings.length > 0 && (
                  <div>
                    <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Structured Findings</h3>
                    <div className="d-flex flex-column gap-2">
                      {findings.map((f, idx) => (
                        <div key={idx} className="p-2 rounded border" style={{ borderColor: "var(--pt-border)", fontSize: 13 }}>
                          <div className="fw-semibold">{f.title}</div>
                          {f.description && <div className="pt-caption mt-1">{f.description}</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
