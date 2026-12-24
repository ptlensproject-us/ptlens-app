import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, ClipboardList, Clock, Play, ShieldCheck } from "lucide-react";
import { useToast } from "../../app/ToastContext";
import { LoadingScreen } from "../../components/LoadingScreen";
import { extractApiErrorMessage } from "../../services/api";
import { attemptsService, candidatePortalService } from "../../services/endpoints";

function getOrCreateSessionId(): string {
  const key = "ptlens_tab_session_id";
  let existing = sessionStorage.getItem(key);
  if (!existing) {
    existing = crypto.randomUUID ? crypto.randomUUID() : `sess-${Date.now()}-${Math.random()}`;
    sessionStorage.setItem(key, existing);
  }
  return existing;
}

export function AssessmentInstructionsPage() {
  const { assessmentId } = useParams<{ assessmentId: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [info, setInfo] = useState<Awaited<ReturnType<typeof candidatePortalService.getInstructions>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!assessmentId) return;
    let active = true;
    candidatePortalService
      .getInstructions(assessmentId)
      .then((res) => {
        if (active) setInfo(res);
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
  }, [assessmentId]);

  async function handleStart() {
    if (!assessmentId) return;
    setStarting(true);
    try {
      const res = await attemptsService.start(assessmentId, getOrCreateSessionId());
      navigate(`/app/player/${res.attempt_id}`, { replace: true });
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setStarting(false);
    }
  }

  if (loading) return <LoadingScreen message="Loading assessment instructions..." />;

  if (error || !info) {
    return (
      <div className="pt-card">
        <div role="alert" className="pt-error-summary mb-3">
          {error || "Assessment not found."}
        </div>
        <Link to="/app" className="pt-btn pt-btn-secondary pt-btn-sm">
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Back to Dashboard</span>
        </Link>
      </div>
    );
  }

  const isResume = info.eligibility.action === "RESUME";

  return (
    <div style={{ maxWidth: 820, margin: "0 auto" }} className="d-flex flex-column gap-4">
      <Link
        to="/app"
        className="d-inline-flex align-items-center gap-1"
        style={{ fontSize: 13, color: "var(--pt-text-secondary)", textDecoration: "none" }}
      >
        <ArrowLeft size={14} aria-hidden="true" />
        <span>Back to My Assessments</span>
      </Link>

      <div className="pt-card">
        <div className="d-flex align-items-center gap-2 mb-2">
          <span className="pt-pill pt-pill-accent pt-mono" style={{ fontSize: 11 }}>{info.code}</span>
          <span className="pt-pill">Version {info.version_number}</span>
        </div>
        <h1 className="pt-hero-title" style={{ fontSize: 26 }}>{info.title}</h1>
        {info.description && (
          <p className="mt-2 mb-0" style={{ color: "var(--pt-text-secondary)" }}>
            {info.description}
          </p>
        )}

        <div className="row g-3 mt-3">
          <div className="col-sm-4">
            <div style={{ padding: 14, borderRadius: 12, backgroundColor: "var(--pt-surface-secondary)", border: "1px solid var(--pt-border)" }}>
              <div className="pt-caption d-flex align-items-center gap-1 mb-1">
                <ClipboardList size={13} aria-hidden="true" /> Questions
              </div>
              <div style={{ fontSize: 20, fontWeight: 700 }}>{info.question_count}</div>
            </div>
          </div>
          <div className="col-sm-4">
            <div style={{ padding: 14, borderRadius: 12, backgroundColor: "var(--pt-surface-secondary)", border: "1px solid var(--pt-border)" }}>
              <div className="pt-caption d-flex align-items-center gap-1 mb-1">
                <Clock size={13} aria-hidden="true" /> Duration
              </div>
              <div style={{ fontSize: 20, fontWeight: 700 }}>
                {info.duration_minutes ? `${info.duration_minutes} mins` : "Untimed"}
              </div>
            </div>
          </div>
          <div className="col-sm-4">
            <div style={{ padding: 14, borderRadius: 12, backgroundColor: "var(--pt-surface-secondary)", border: "1px solid var(--pt-border)" }}>
              <div className="pt-caption d-flex align-items-center gap-1 mb-1">
                <ShieldCheck size={13} aria-hidden="true" /> Attempts Used
              </div>
              <div style={{ fontSize: 20, fontWeight: 700 }}>
                {info.eligibility.attempts_used ?? 0} / {info.permitted_attempts}
              </div>
            </div>
          </div>
        </div>

        <hr style={{ borderColor: "var(--pt-border)", margin: "24px 0" }} />

        <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 10 }}>Instructions &amp; Rules</h2>
        <div
          style={{
            fontSize: 14,
            lineHeight: "22px",
            color: "var(--pt-text-primary)",
            whiteSpace: "pre-wrap",
            marginBottom: 20,
          }}
        >
          {info.instructions || "Read each question carefully. Your answers are autosaved as you progress."}
        </div>

        <div
          className="d-flex align-items-center gap-2 mb-4"
          style={{
            padding: "10px 14px",
            borderRadius: 10,
            backgroundColor: "var(--pt-success-bg)",
            border: "1px solid var(--pt-success-border)",
            color: "var(--pt-success-text)",
            fontSize: 13,
          }}
        >
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>Browser ready · Timer is enforced authoritatively by the server.</span>
        </div>

        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <span className="pt-caption">
            {isResume
              ? "You have an active in-progress attempt."
              : "Starting creates a timed attempt bound to this published version."}
          </span>
          <button
            type="button"
            className="pt-btn pt-btn-primary"
            disabled={!info.eligibility.eligible || starting}
            onClick={handleStart}
          >
            <Play size={15} aria-hidden="true" />
            <span>
              {starting
                ? "Starting..."
                : isResume
                ? "Resume Assessment"
                : "Start Assessment"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
