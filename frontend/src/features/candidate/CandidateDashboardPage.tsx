import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  PlayCircle,
  RotateCcw,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { candidatePortalService } from "../../services/endpoints";
import type { CandidateDashboardResponse } from "../../types";

export function CandidateDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<CandidateDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    candidatePortalService
      .getDashboard()
      .then((res) => {
        if (active) setData(res);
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

  const displayName =
    user?.profile?.display_name ||
    user?.profile?.first_name ||
    user?.email?.split("@")[0] ||
    "Candidate";

  return (
    <div className="d-flex flex-column" style={{ gap: 24 }}>
      <section className="pt-hero-banner" aria-label="Candidate Workspace">
        <div>
          <div className="pt-hero-greeting">Welcome back, {displayName}</div>
          <h1 className="pt-hero-title">My Assessments</h1>
          <p className="pt-hero-desc">
            Start a new published assessment, resume an in-progress attempt, or review your history.
          </p>
        </div>
      </section>

      {error && (
        <div role="alert" className="pt-error-summary">
          {error}
        </div>
      )}

      {/* Summary KPIs */}
      <section className="pt-kpi-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
        <div className="pt-kpi-card">
          <div className="pt-kpi-top">
            <span className="pt-kpi-icon pt-kpi-icon-purple"><ClipboardList size={20} /></span>
            <div>
              <div className="pt-card-title" style={{ fontSize: 13 }}>Available</div>
              <div className="pt-kpi-number">{loading ? "—" : data?.summary.available_assessments ?? 0}</div>
            </div>
          </div>
        </div>
        <div className="pt-kpi-card">
          <div className="pt-kpi-top">
            <span className="pt-kpi-icon pt-kpi-icon-amber"><PlayCircle size={20} /></span>
            <div>
              <div className="pt-card-title" style={{ fontSize: 13 }}>In Progress</div>
              <div className="pt-kpi-number">{loading ? "—" : data?.summary.in_progress_attempts ?? 0}</div>
            </div>
          </div>
        </div>
        <div className="pt-kpi-card">
          <div className="pt-kpi-top">
            <span className="pt-kpi-icon pt-kpi-icon-green"><CheckCircle2 size={20} /></span>
            <div>
              <div className="pt-card-title" style={{ fontSize: 13 }}>Completed</div>
              <div className="pt-kpi-number">{loading ? "—" : data?.summary.completed_attempts ?? 0}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Assessment Cards */}
      <section>
        <h2 className="pt-section-title mb-3">Published Assessments</h2>
        {loading ? (
          <div className="row g-3">
            {[1, 2].map((i) => (
              <div key={i} className="col-md-6">
                <div className="pt-card"><Skeleton height={110} /></div>
              </div>
            ))}
          </div>
        ) : !data || data.assessments.length === 0 ? (
          <div className="pt-card">
            <EmptyState
              icon={<ClipboardList size={22} />}
              title="No assessments available yet"
              description="Published assessments assigned to your account will appear here."
            />
          </div>
        ) : (
          <div className="row g-3">
            {data.assessments.map((asm) => {
              const isResume = asm.eligibility.action === "RESUME";
              return (
                <div key={asm.assessment_id} className="col-md-6 col-xl-4">
                  <div className="pt-card h-100 d-flex flex-column justify-content-between" style={{ gap: 16 }}>
                    <div>
                      <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                        <span className="pt-pill pt-pill-accent pt-mono" style={{ fontSize: 11 }}>
                          {asm.code}
                        </span>
                        <span
                          className={`pt-pill ${
                            isResume
                              ? "pt-pill-warning"
                              : asm.eligibility.eligible
                              ? "pt-pill-success"
                              : ""
                          }`}
                        >
                          {isResume ? "In Progress" : asm.eligibility.eligible ? "Available" : "Unavailable"}
                        </span>
                      </div>
                      <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 6 }}>{asm.title}</h3>
                      {asm.description && (
                        <p className="pt-caption mb-3" style={{ color: "var(--pt-text-secondary)" }}>
                          {asm.description}
                        </p>
                      )}
                      <div className="d-flex flex-wrap gap-3 pt-caption">
                        <span className="d-inline-flex align-items-center gap-1">
                          <ClipboardList size={13} aria-hidden="true" />
                          {asm.question_count} questions
                        </span>
                        <span className="d-inline-flex align-items-center gap-1">
                          <Clock size={13} aria-hidden="true" />
                          {asm.duration_minutes ? `${asm.duration_minutes} mins` : "Untimed"}
                        </span>
                        <span>
                          Attempts: {asm.eligibility.attempts_used ?? 0}/{asm.permitted_attempts}
                        </span>
                      </div>
                    </div>

                    <div>
                      {isResume && asm.eligibility.resume_attempt_id ? (
                        <Link
                          to={`/app/player/${asm.eligibility.resume_attempt_id}`}
                          className="pt-btn pt-btn-primary w-100 justify-content-between"
                        >
                          <span className="d-inline-flex align-items-center gap-2">
                            <RotateCcw size={15} aria-hidden="true" />
                            Resume Assessment
                          </span>
                          <ArrowRight size={15} aria-hidden="true" />
                        </Link>
                      ) : asm.eligibility.eligible ? (
                        <Link
                          to={`/app/assessments/${asm.assessment_id}/instructions`}
                          className="pt-btn pt-btn-primary w-100 justify-content-between"
                        >
                          <span>Start Assessment</span>
                          <ArrowRight size={15} aria-hidden="true" />
                        </Link>
                      ) : (
                        <div className="pt-caption" style={{ color: "var(--pt-text-muted)" }}>
                          {asm.eligibility.reason || "Not eligible to start."}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Attempt History */}
      <section className="pt-card p-0 overflow-hidden">
        <div
          className="d-flex align-items-center justify-content-between"
          style={{ padding: "18px 24px", borderBottom: "1px solid var(--pt-border)" }}
        >
          <h2 className="pt-section-title" style={{ fontSize: 17 }}>Recent Attempts</h2>
          <Link to="/app/history" style={{ fontSize: 13, fontWeight: 500, color: "var(--pt-primary)", textDecoration: "none" }}>
            View All History
          </Link>
        </div>
        <div className="table-responsive">
          <table className="pt-table">
            <thead>
              <tr>
                <th>Assessment</th>
                <th>Attempt</th>
                <th>Status</th>
                <th>Started</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {!data || data.recent_attempts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-4" style={{ color: "var(--pt-text-muted)" }}>
                    No attempts started yet.
                  </td>
                </tr>
              ) : (
                data.recent_attempts.map((a) => (
                  <tr key={a.attempt_id}>
                    <td style={{ fontWeight: 500 }}>{a.assessment_title}</td>
                    <td className="pt-tabular">#{a.attempt_number}</td>
                    <td>
                      <span
                        className={`pt-pill ${
                          a.status === "SUBMITTED"
                            ? "pt-pill-success"
                            : a.status === "IN_PROGRESS"
                            ? "pt-pill-warning"
                            : "pt-pill-danger"
                        }`}
                      >
                        {a.status.replace("_", " ")}
                      </span>
                    </td>
                    <td className="pt-tabular" style={{ fontSize: 13, color: "var(--pt-text-secondary)" }}>
                      {new Date(a.started_at).toLocaleString()}
                    </td>
                    <td>
                      {a.status === "IN_PROGRESS" ? (
                        <Link to={`/app/player/${a.attempt_id}`} className="pt-btn pt-btn-secondary pt-btn-sm">
                          Resume
                        </Link>
                      ) : (
                        <span className="pt-caption" style={{ color: "var(--pt-text-muted)" }}>
                          Report pending
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
