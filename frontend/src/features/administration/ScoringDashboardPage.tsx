import { useCallback, useEffect, useState } from "react";
import { BarChart3, Eye, RefreshCw, RotateCcw, X } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { useToast } from "../../app/ToastContext";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { apiClient, extractApiErrorMessage } from "../../services/api";

interface ScoringRow {
  id: string;
  attempt_id: string;
  candidate_email: string;
  assessment_code: string;
  assessment_title: string;
  version_code: string;
  status: string;
  raw_score: string;
  max_score: string;
  display_percentage: string;
  correct_count: number;
  incorrect_count: number;
  unanswered_count: number;
  calculated_at: string | null;
}

interface ReportContract {
  assessment: { code: string; title: string; version_number: number };
  attempt: { id: string; attempt_number: number; status: string };
  measured_results: {
    available: boolean;
    raw_score: string | null;
    max_score: string | null;
    display_percentage: string | null;
    correct_count: number | null;
    incorrect_count: number | null;
    unanswered_count: number | null;
    dimension_breakdowns: Array<{
      dimension_name: string;
      tag_label: string;
      correct_count: number;
      total_questions: number;
      marks_awarded: string;
      max_marks: string;
      performance_percentage: string;
    }>;
  };
  interpretation: {
    available: boolean;
    findings: Array<{
      finding_id: string;
      category: string;
      title: string;
      description: string;
      rule_id: string;
      rule_version: string;
    }>;
  };
  provenance: {
    scoring_version: string | null;
    feature_version: string | null;
    diagnostic_config_version: string | null;
  };
}

export function ScoringDashboardPage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole("ADMINISTRATOR");
  const { showToast } = useToast();

  const [pendingCount, setPendingCount] = useState(0);
  const [rows, setRows] = useState<ScoringRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<ReportContract | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await apiClient.get<{ pending_count: number; results: ScoringRow[] }>(
        "/admin/scoring/"
      );
      setPendingCount(data.pending_count);
      setRows(data.results);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleViewAnalytics(attemptId: string) {
    try {
      const { data } = await apiClient.get<ReportContract>(
        `/admin/analytics/attempts/${attemptId}/`
      );
      setSelected(data);
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  async function handleRecalculate(attemptId: string) {
    const reason = window.prompt("Enter reason for recalculation (audited):") || "Manual recalculation";
    try {
      await apiClient.post(`/admin/scoring/attempts/${attemptId}/recalculate/`, { reason });
      showToast("Recalculation completed; prior history preserved.", "success");
      await load();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div>
          <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>
            Scoring &amp; Diagnostic Analytics
          </h1>
          <p className="pt-caption mt-1 mb-0">
            Versioned server-side scoring calculations, multidimensional taxonomy breakdowns, and traceable findings.
          </p>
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
            <div className="pt-card-title" style={{ fontSize: 13 }}>Awaiting Processing</div>
            <div className="pt-kpi-number">{loading ? "—" : pendingCount}</div>
          </div>
        </div>
        <div className="col-sm-6 col-lg-3">
          <div className="pt-kpi-card">
            <div className="pt-card-title" style={{ fontSize: 13 }}>Scored Attempts</div>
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
                <th>Assessment</th>
                <th>Raw Score</th>
                <th>Percentage</th>
                <th>Version</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td><Skeleton width={150} /></td>
                    <td><Skeleton width={140} /></td>
                    <td><Skeleton width={60} /></td>
                    <td><Skeleton width={50} /></td>
                    <td><Skeleton width={110} /></td>
                    <td><Skeleton width={80} /></td>
                    <td><Skeleton width={120} /></td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <EmptyState
                      icon={<BarChart3 size={20} />}
                      title="No scored attempts yet"
                      description="Completed candidate attempts will appear here once processed by the scoring pipeline."
                    />
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontSize: 13 }}>{r.candidate_email}</td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{r.assessment_title}</div>
                      <div className="pt-caption pt-mono" style={{ fontSize: 11 }}>{r.assessment_code}</div>
                    </td>
                    <td className="pt-tabular" style={{ fontWeight: 600 }}>
                      {r.raw_score} / {r.max_score}
                    </td>
                    <td className="pt-tabular" style={{ fontWeight: 600 }}>{r.display_percentage}%</td>
                    <td className="pt-mono" style={{ fontSize: 11, color: "var(--pt-text-secondary)" }}>
                      {r.version_code}
                    </td>
                    <td>
                      <span className={`pt-pill ${r.status === "COMPLETED" ? "pt-pill-success" : "pt-pill-warning"}`}>
                        {r.status}
                      </span>
                    </td>
                    <td>
                      <div className="d-flex gap-1">
                        <button
                          type="button"
                          className="pt-btn pt-btn-secondary pt-btn-sm"
                          onClick={() => handleViewAnalytics(r.attempt_id)}
                        >
                          <Eye size={13} aria-hidden="true" />
                          <span>Inspect</span>
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            className="pt-btn pt-btn-ghost pt-btn-sm"
                            onClick={() => handleRecalculate(r.attempt_id)}
                            title="Recalculate (preserves history)"
                          >
                            <RotateCcw size={13} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Report Data Contract Modal */}
      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(23, 21, 43, 0.35)",
            zIndex: 1060,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div className="pt-card" style={{ width: "100%", maxWidth: 720, maxHeight: "88vh", overflowY: "auto" }}>
            <div className="d-flex align-items-start justify-content-between mb-3">
              <div>
                <h2 className="pt-section-title">{selected.assessment.title}</h2>
                <div className="pt-caption pt-mono">
                  {selected.assessment.code} · v{selected.assessment.version_number} · Attempt #{selected.attempt.attempt_number}
                </div>
              </div>
              <button
                type="button"
                className="pt-icon-btn"
                style={{ width: 32, height: 32 }}
                onClick={() => setSelected(null)}
                aria-label="Close analytics dialog"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="row g-3 mb-4">
              <div className="col-4">
                <div className="pt-caption">Raw Score</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>
                  {selected.measured_results.raw_score} / {selected.measured_results.max_score}
                </div>
              </div>
              <div className="col-4">
                <div className="pt-caption">Percentage</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>
                  {selected.measured_results.display_percentage}%
                </div>
              </div>
              <div className="col-4">
                <div className="pt-caption">C / I / U</div>
                <div style={{ fontSize: 16, fontWeight: 600 }}>
                  {selected.measured_results.correct_count} / {selected.measured_results.incorrect_count} / {selected.measured_results.unanswered_count}
                </div>
              </div>
            </div>

            <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Dimension Breakdowns</h3>
            {selected.measured_results.dimension_breakdowns.length === 0 ? (
              <p className="pt-caption mb-4">No taxonomy mappings attached to these questions.</p>
            ) : (
              <div className="table-responsive mb-4">
                <table className="pt-table" style={{ fontSize: 13 }}>
                  <thead>
                    <tr>
                      <th>Dimension</th>
                      <th>Tag</th>
                      <th>Correct</th>
                      <th>Marks</th>
                      <th>%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.measured_results.dimension_breakdowns.map((d, idx) => (
                      <tr key={idx}>
                        <td>{d.dimension_name}</td>
                        <td>{d.tag_label}</td>
                        <td className="pt-tabular">{d.correct_count} / {d.total_questions}</td>
                        <td className="pt-tabular">{d.marks_awarded} / {d.max_marks}</td>
                        <td className="pt-tabular" style={{ fontWeight: 600 }}>{d.performance_percentage}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
              Diagnostic Findings ({selected.interpretation.available ? "Configured" : "No active config"})
            </h3>
            {selected.interpretation.findings.length === 0 ? (
              <p className="pt-caption mb-3">No findings generated (no active approved diagnostic rules matched).</p>
            ) : (
              <div className="d-flex flex-column gap-2 mb-3">
                {selected.interpretation.findings.map((f) => (
                  <div
                    key={f.finding_id}
                    style={{
                      padding: "10px 12px",
                      borderRadius: 10,
                      border: "1px solid var(--pt-border)",
                      backgroundColor: "var(--pt-surface-secondary)",
                    }}
                  >
                    <div className="d-flex justify-content-between">
                      <strong style={{ fontSize: 13 }}>{f.title}</strong>
                      <span className="pt-pill pt-pill-accent" style={{ fontSize: 11 }}>{f.category}</span>
                    </div>
                    {f.description && <div className="pt-caption mt-1">{f.description}</div>}
                    <div className="pt-caption pt-mono mt-1" style={{ fontSize: 11 }}>
                      rule: {f.rule_id}@v{f.rule_version}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-caption pt-mono" style={{ fontSize: 11, borderTop: "1px solid var(--pt-border)", paddingTop: 10 }}>
              scoring: {selected.provenance.scoring_version || "—"} · features: {selected.provenance.feature_version || "—"} · diagnostics: {selected.provenance.diagnostic_config_version || "none"}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
