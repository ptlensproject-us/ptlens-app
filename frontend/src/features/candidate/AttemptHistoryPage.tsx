import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ClipboardList, PlayCircle } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { candidatePortalService } from "../../services/endpoints";
import type { CandidateAttemptSummary } from "../../types";

export function AttemptHistoryPage() {
  const [attempts, setAttempts] = useState<CandidateAttemptSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    candidatePortalService
      .getAttemptHistory()
      .then((res) => {
        if (active) setAttempts(res.results);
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
        <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>Attempt History</h1>
        <p className="pt-caption mt-1 mb-0">
          Your past and active assessment attempts. Diagnostic reports appear once released.
        </p>
      </div>

      {error && (
        <div role="alert" className="pt-error-summary">
          {error}
        </div>
      )}

      <div className="pt-card p-0 overflow-hidden">
        <div className="table-responsive">
          <table className="pt-table">
            <thead>
              <tr>
                <th>Assessment</th>
                <th>Attempt</th>
                <th>Status</th>
                <th>Started</th>
                <th>Submitted / Timed Out</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <tr key={i}>
                    <td><Skeleton width={160} /></td>
                    <td><Skeleton width={40} /></td>
                    <td><Skeleton width={80} /></td>
                    <td><Skeleton width={120} /></td>
                    <td><Skeleton width={120} /></td>
                    <td><Skeleton width={70} /></td>
                  </tr>
                ))
              ) : attempts.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <EmptyState
                      icon={<ClipboardList size={20} />}
                      title="No attempts yet"
                      description="Start an assessment from your dashboard to see your attempt history."
                      action={
                        <Link to="/app" className="pt-btn pt-btn-primary pt-btn-sm">
                          Go to My Assessments
                        </Link>
                      }
                    />
                  </td>
                </tr>
              ) : (
                attempts.map((a) => (
                  <tr key={a.attempt_id}>
                    <td>
                      <div style={{ fontWeight: 500 }}>{a.assessment_title}</div>
                      <div className="pt-caption pt-mono" style={{ fontSize: 11 }}>
                        {a.assessment_code} · v{a.assessment_version_number}
                      </div>
                    </td>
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
                    <td className="pt-tabular" style={{ fontSize: 13 }}>
                      {new Date(a.started_at).toLocaleString()}
                    </td>
                    <td className="pt-tabular" style={{ fontSize: 13, color: "var(--pt-text-secondary)" }}>
                      {a.submitted_at
                        ? new Date(a.submitted_at).toLocaleString()
                        : a.timed_out_at
                        ? new Date(a.timed_out_at).toLocaleString()
                        : "—"}
                    </td>
                    <td>
                      {a.resume_eligible ? (
                        <Link to={`/app/player/${a.attempt_id}`} className="pt-btn pt-btn-primary pt-btn-sm">
                          <PlayCircle size={13} aria-hidden="true" />
                          <span>Resume</span>
                        </Link>
                      ) : (
                        <span className="pt-caption" style={{ color: "var(--pt-text-muted)" }}>
                          Report unavailable
                        </span>
                      )}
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
