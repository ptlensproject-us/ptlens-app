import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Loader2,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { useToast } from "../../app/ToastContext";
import { LoadingScreen } from "../../components/LoadingScreen";
import { PTLensLogo } from "../../components/PTLensLogo";
import { extractApiErrorMessage } from "../../services/api";
import { attemptsService } from "../../services/endpoints";
import type { AttemptQuestion, AttemptStateResponse, SavedResponseState } from "../../types";

type SaveStatus = "saved" | "saving" | "offline" | "pending" | "failed" | "reconnecting";

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function makeClientEventId(prefix: string): string {
  return crypto.randomUUID
    ? `${prefix}-${crypto.randomUUID()}`
    : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function getSessionId(): string {
  const key = "ptlens_tab_session_id";
  let existing = sessionStorage.getItem(key);
  if (!existing) {
    existing = makeClientEventId("sess");
    sessionStorage.setItem(key, existing);
  }
  return existing;
}

export function AssessmentPlayerPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [state, setState] = useState<AttemptStateResponse | null>(null);
  const [questions, setQuestions] = useState<AttemptQuestion[]>([]);
  const [responses, setResponses] = useState<Record<string, SavedResponseState>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSecs, setRemainingSecs] = useState<number | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [staleTabWarning, setStaleTabWarning] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const pendingQueueKey = attemptId ? `ptlens_pending_${attemptId}` : "";
  const visitedRef = useRef<Set<string>>(new Set());
  const sessionId = useMemo(() => getSessionId(), []);

  // Load questions + authoritative state on mount
  useEffect(() => {
    if (!attemptId) return;
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [qRes, sRes] = await Promise.all([
          attemptsService.getQuestions(attemptId!),
          attemptsService.getState(attemptId!),
        ]);
        if (!active) return;
        setQuestions(qRes.questions);
        setState(sRes);
        setResponses(sRes.responses || {});
        setCurrentIndex(
          Math.min(sRes.current_question_index || 0, Math.max(0, qRes.questions.length - 1))
        );
        setRemainingSecs(sRes.remaining_seconds);

        // Emit SESSION_STARTED telemetry event (best effort)
        attemptsService
          .ingestEvents(attemptId!, [
            {
              event_type: "SESSION_STARTED",
              client_event_id: makeClientEventId("sess-start"),
              client_timestamp: new Date().toISOString(),
              payload: { session_id: sessionId },
            },
          ])
          .catch(() => undefined);
      } catch (err) {
        if (active) setError(extractApiErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [attemptId, sessionId]);

  // Countdown tick synced to server-provided remaining_seconds
  useEffect(() => {
    if (remainingSecs === null || state?.status !== "IN_PROGRESS") return;
    if (remainingSecs <= 0) {
      // Trigger server-authoritative expiry check
      if (attemptId) {
        attemptsService
          .getState(attemptId)
          .then((fresh) => {
            setState(fresh);
            setRemainingSecs(fresh.remaining_seconds);
          })
          .catch(() => undefined);
      }
      return;
    }
    const timer = window.setInterval(() => {
      setRemainingSecs((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [remainingSecs, state?.status, attemptId]);

  // Online/offline listeners & reconnect sync
  const flushPendingQueue = useCallback(async () => {
    if (!attemptId || !pendingQueueKey) return;
    const raw = localStorage.getItem(pendingQueueKey);
    if (!raw) return;
    let pending: Array<Record<string, unknown>> = [];
    try {
      pending = JSON.parse(raw);
    } catch {
      localStorage.removeItem(pendingQueueKey);
      return;
    }
    if (!pending.length) return;

    setSaveStatus("reconnecting");
    try {
      const res = await attemptsService.sync(attemptId, {
        responses: pending,
        events: [
          {
            event_type: "SESSION_RECONNECTED",
            client_event_id: makeClientEventId("reconn"),
            client_timestamp: new Date().toISOString(),
            payload: { synced_count: pending.length },
          },
        ],
      });
      localStorage.removeItem(pendingQueueKey);
      if (res.conflicts && res.conflicts.length > 0) {
        showToast("A newer answer revision was detected on the server. Reloaded latest state.", "info");
        const fresh = await attemptsService.getState(attemptId);
        setResponses(fresh.responses || {});
        setState(fresh);
      }
      setSaveStatus("saved");
    } catch {
      setSaveStatus("failed");
    }
  }, [attemptId, pendingQueueKey, showToast]);

  useEffect(() => {
    function handleOnline() {
      setIsOnline(true);
      flushPendingQueue();
    }
    function handleOffline() {
      setIsOnline(false);
      setSaveStatus("offline");
    }
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [flushPendingQueue]);

  // Heartbeat & stale-tab check every 30s
  useEffect(() => {
    if (!attemptId || state?.status !== "IN_PROGRESS") return;
    const id = window.setInterval(() => {
      if (!navigator.onLine) return;
      attemptsService
        .heartbeat(attemptId, sessionId)
        .then((hb) => {
          setStaleTabWarning(!hb.is_active_tab);
          if (hb.remaining_seconds !== null) {
            setRemainingSecs(hb.remaining_seconds);
          }
          if (hb.status !== "IN_PROGRESS") {
            setState((prev) => (prev ? { ...prev, status: hb.status as AttemptStateResponse["status"] } : prev));
          }
        })
        .catch(() => undefined);
    }, 30000);
    return () => window.clearInterval(id);
  }, [attemptId, sessionId, state?.status]);

  // Visibility telemetry
  useEffect(() => {
    if (!attemptId || state?.status !== "IN_PROGRESS") return;
    function onVisChange() {
      attemptsService
        .ingestEvents(attemptId!, [
          {
            event_type: "PAGE_VISIBILITY_CHANGED",
            client_event_id: makeClientEventId("vis"),
            client_timestamp: new Date().toISOString(),
            payload: { hidden: document.hidden },
          },
        ])
        .catch(() => undefined);
    }
    document.addEventListener("visibilitychange", onVisChange);
    return () => document.removeEventListener("visibilitychange", onVisChange);
  }, [attemptId, state?.status]);

  const currentQuestion = questions[currentIndex];

  // Emit QUESTION_VIEWED / QUESTION_REVISITED on navigation
  useEffect(() => {
    if (!attemptId || !currentQuestion || state?.status !== "IN_PROGRESS") return;
    const qvId = currentQuestion.question_version_id;
    const isRevisit = visitedRef.current.has(qvId);
    visitedRef.current.add(qvId);
    attemptsService
      .ingestEvents(attemptId, [
        {
          event_type: isRevisit ? "QUESTION_REVISITED" : "QUESTION_VIEWED",
          client_event_id: makeClientEventId("view"),
          question_id: qvId,
          client_timestamp: new Date().toISOString(),
          payload: { index: currentIndex },
        },
      ])
      .catch(() => undefined);
  }, [attemptId, currentQuestion, currentIndex, state?.status]);

  const persistResponse = useCallback(
    async (
      qvId: string,
      patch: { selected_option_keys?: string[]; is_flagged?: boolean }
    ) => {
      if (!attemptId || state?.status !== "IN_PROGRESS") return;
      const existing = responses[qvId];
      const expectedRevision = existing?.revision ?? 0;
      const clientEventId = makeClientEventId("save");
      const clientTimestamp = new Date().toISOString();

      // Optimistic local update clearly marked as saving/pending
      setResponses((prev) => ({
        ...prev,
        [qvId]: {
          selected_option_keys:
            patch.selected_option_keys !== undefined
              ? patch.selected_option_keys
              : prev[qvId]?.selected_option_keys || [],
          is_flagged:
            patch.is_flagged !== undefined
              ? patch.is_flagged
              : prev[qvId]?.is_flagged || false,
          revision: expectedRevision,
          saved_at: clientTimestamp,
        },
      }));

      const payload = {
        question_version_id: qvId,
        ...patch,
        expected_revision: expectedRevision,
        client_event_id: clientEventId,
        client_timestamp: clientTimestamp,
        current_question_index: currentIndex,
      };

      if (!navigator.onLine) {
        setSaveStatus("offline");
        try {
          const existingQueue = JSON.parse(localStorage.getItem(pendingQueueKey) || "[]");
          existingQueue.push(payload);
          localStorage.setItem(pendingQueueKey, JSON.stringify(existingQueue));
        } catch {
          // ignore storage quota errors
        }
        return;
      }

      setSaveStatus("saving");
      try {
        const res = await attemptsService.saveResponse(attemptId, payload);
        setResponses((prev) => ({
          ...prev,
          [qvId]: {
            selected_option_keys: res.selected_option_keys,
            is_flagged: res.is_flagged,
            revision: res.revision,
            saved_at: res.saved_at,
          },
        }));
        if (res.server_remaining_seconds !== null) {
          setRemainingSecs(res.server_remaining_seconds);
        }
        setSaveStatus("saved");
      } catch (err: unknown) {
        const maybeStatus = (err as { response?: { status?: number } })?.response?.status;
        if (maybeStatus === 409) {
          setSaveStatus("failed");
          showToast(extractApiErrorMessage(err), "error");
          const fresh = await attemptsService.getState(attemptId).catch(() => null);
          if (fresh) {
            setState(fresh);
            setResponses(fresh.responses || {});
          }
          return;
        }
        // Transient failure -> queue locally for retry on reconnect
        setSaveStatus("pending");
        try {
          const existingQueue = JSON.parse(localStorage.getItem(pendingQueueKey) || "[]");
          existingQueue.push(payload);
          localStorage.setItem(pendingQueueKey, JSON.stringify(existingQueue));
        } catch {
          // ignore storage errors
        }
      }
    },
    [attemptId, currentIndex, pendingQueueKey, responses, showToast, state?.status]
  );

  function handleSelectOption(optionKey: string) {
    if (!currentQuestion || state?.status !== "IN_PROGRESS") return;
    const qvId = currentQuestion.question_version_id;
    const currentKeys = responses[qvId]?.selected_option_keys || [];

    let nextKeys: string[];
    if (currentQuestion.question_type === "MCQ_MULTI") {
      nextKeys = currentKeys.includes(optionKey)
        ? currentKeys.filter((k) => k !== optionKey)
        : [...currentKeys, optionKey].sort();
    } else {
      nextKeys = [optionKey];
    }
    persistResponse(qvId, { selected_option_keys: nextKeys });
  }

  function handleToggleFlag() {
    if (!currentQuestion || state?.status !== "IN_PROGRESS") return;
    const qvId = currentQuestion.question_version_id;
    const currentFlag = Boolean(responses[qvId]?.is_flagged);
    persistResponse(qvId, { is_flagged: !currentFlag });
  }

  async function handleSubmit() {
    if (!attemptId) return;
    setSubmitting(true);
    try {
      await flushPendingQueue();
      const res = await attemptsService.submit(attemptId);
      setShowReviewModal(false);
      showToast(
        res.status === "TIMED_OUT"
          ? "Time expired. Your attempt has been finalized."
          : "Assessment submitted successfully.",
        "success"
      );
      navigate("/app/history", { replace: true });
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <LoadingScreen message="Loading assessment player..." />;

  if (error || !state) {
    return (
      <div className="container py-5" style={{ maxWidth: 640 }}>
        <div className="pt-card">
          <div role="alert" className="pt-error-summary mb-3">
            {error || "Attempt could not be loaded."}
          </div>
          <Link to="/app" className="pt-btn pt-btn-secondary pt-btn-sm">
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (state.status !== "IN_PROGRESS") {
    return (
      <div className="container py-5" style={{ maxWidth: 600 }}>
        <div className="pt-card text-center">
          <CheckCircle2 size={36} style={{ color: "var(--pt-primary)", marginBottom: 12 }} aria-hidden="true" />
          <h1 className="pt-section-title mb-2">
            Attempt {state.status === "TIMED_OUT" ? "Timed Out" : "Submitted"}
          </h1>
          <p className="pt-caption mb-4">
            This attempt ({state.assessment_title} · #{state.attempt_number}) is finalized and locked.
          </p>
          <Link to="/app/history" className="pt-btn pt-btn-primary">
            View Attempt History
          </Link>
        </div>
      </div>
    );
  }

  const answeredCount = questions.filter(
    (q) => (responses[q.question_version_id]?.selected_option_keys || []).length > 0
  ).length;
  const flaggedCount = questions.filter(
    (q) => responses[q.question_version_id]?.is_flagged
  ).length;
  const unansweredCount = questions.length - answeredCount;
  const curResp = currentQuestion ? responses[currentQuestion.question_version_id] : undefined;

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "var(--pt-background)", display: "flex", flexDirection: "column" }}>
      {/* Examination Header */}
      <header
        style={{
          height: 68,
          backgroundColor: "var(--pt-surface)",
          borderBottom: "1px solid var(--pt-border)",
          padding: "0 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          position: "sticky",
          top: 0,
          zIndex: 1020,
        }}
      >
        <div className="d-flex align-items-center gap-3" style={{ minWidth: 0 }}>
          <PTLensLogo compact />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 600, color: "var(--pt-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {state.assessment_title}
            </div>
            <div className="pt-caption">
              Attempt #{state.attempt_number} · {answeredCount}/{questions.length} answered
            </div>
          </div>
        </div>

        <div className="d-flex align-items-center gap-3" style={{ flexShrink: 0 }}>
          {/* Save / Sync Status */}
          <span
            className={`pt-pill ${
              saveStatus === "saved"
                ? "pt-pill-success"
                : saveStatus === "saving" || saveStatus === "reconnecting"
                ? "pt-pill-accent"
                : "pt-pill-warning"
            }`}
            aria-live="polite"
          >
            {saveStatus === "saving" || saveStatus === "reconnecting" ? (
              <Loader2 size={12} aria-hidden="true" />
            ) : isOnline ? (
              <Wifi size={12} aria-hidden="true" />
            ) : (
              <WifiOff size={12} aria-hidden="true" />
            )}
            <span style={{ textTransform: "capitalize" }}>
              {saveStatus === "saved"
                ? "Saved"
                : saveStatus === "saving"
                ? "Saving..."
                : saveStatus === "offline"
                ? "Offline (Queued)"
                : saveStatus === "pending"
                ? "Sync Pending"
                : saveStatus === "reconnecting"
                ? "Syncing..."
                : "Save Failed"}
            </span>
          </span>

          {/* Server-Authoritative Timer */}
          {remainingSecs !== null && (
            <span
              className={`pt-pill pt-tabular ${remainingSecs < 300 ? "pt-pill-danger" : "pt-pill-accent"}`}
              style={{ fontSize: 14, fontWeight: 600, padding: "5px 12px" }}
              aria-label="Time remaining"
            >
              <Clock size={14} aria-hidden="true" />
              <span>{formatClock(remainingSecs)}</span>
            </span>
          )}
        </div>
      </header>

      {/* Banners */}
      {!isOnline && (
        <div
          role="alert"
          style={{
            backgroundColor: "var(--pt-warning-bg)",
            borderBottom: "1px solid var(--pt-warning-border)",
            color: "var(--pt-warning-text)",
            padding: "8px 24px",
            fontSize: 13,
            textAlign: "center",
          }}
        >
          You are offline. Changes are queued locally and will synchronize automatically when reconnected.
        </div>
      )}
      {staleTabWarning && (
        <div
          role="alert"
          style={{
            backgroundColor: "var(--pt-danger-bg)",
            borderBottom: "1px solid var(--pt-danger-border)",
            color: "var(--pt-danger-text)",
            padding: "8px 24px",
            fontSize: 13,
            textAlign: "center",
          }}
        >
          <AlertTriangle size={14} className="me-1" aria-hidden="true" />
          This attempt appears open in another browser tab. Avoid editing in multiple tabs simultaneously.
        </div>
      )}

      {/* Main Player Area */}
      <main
        className="flex-grow-1"
        style={{ padding: "24px", maxWidth: 1240, width: "100%", margin: "0 auto" }}
      >
        <div className="row g-4">
          {/* Question Card */}
          <div className="col-lg-8">
            {currentQuestion && (
              <div className="pt-card" style={{ minHeight: 380 }}>
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                  <div className="d-flex align-items-center gap-2">
                    <span className="pt-pill pt-pill-accent">
                      Question {currentIndex + 1} of {questions.length}
                    </span>
                    <span className="pt-caption pt-mono">{currentQuestion.question_code}</span>
                  </div>
                  <button
                    type="button"
                    className={`pt-btn pt-btn-sm ${curResp?.is_flagged ? "pt-btn-primary" : "pt-btn-secondary"}`}
                    onClick={handleToggleFlag}
                  >
                    <Flag size={13} aria-hidden="true" />
                    <span>{curResp?.is_flagged ? "Flagged" : "Flag for Review"}</span>
                  </button>
                </div>

                <div
                  style={{
                    fontSize: 16,
                    fontWeight: 500,
                    lineHeight: "25px",
                    color: "var(--pt-text-primary)",
                    marginBottom: 24,
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {currentQuestion.stem}
                </div>

                <div className="d-flex flex-column gap-2">
                  {currentQuestion.options.map((opt) => {
                    const selected = (curResp?.selected_option_keys || []).includes(opt.option_key);
                    return (
                      <button
                        key={opt.option_key}
                        type="button"
                        onClick={() => handleSelectOption(opt.option_key)}
                        className="text-start w-100 d-flex align-items-start gap-3"
                        style={{
                          padding: "14px 16px",
                          borderRadius: 12,
                          border: selected
                            ? "1.5px solid var(--pt-primary)"
                            : "1px solid var(--pt-border)",
                          backgroundColor: selected
                            ? "var(--pt-primary-light)"
                            : "var(--pt-surface)",
                          color: "var(--pt-text-primary)",
                          cursor: "pointer",
                          transition: "all 150ms ease-out",
                        }}
                      >
                        <span
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 8,
                            backgroundColor: selected ? "var(--pt-primary)" : "var(--pt-surface-secondary)",
                            color: selected ? "#FFFFFF" : "var(--pt-text-secondary)",
                            fontSize: 13,
                            fontWeight: 600,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                          }}
                        >
                          {opt.option_key}
                        </span>
                        <span style={{ fontSize: 14, lineHeight: "22px", paddingTop: 2 }}>
                          {opt.option_text}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Question Palette */}
          <div className="col-lg-4">
            <div className="pt-card">
              <h2 style={{ fontSize: 15, fontWeight: 600, marginBottom: 14 }}>Question Navigator</h2>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
                  gap: 8,
                  marginBottom: 18,
                }}
              >
                {questions.map((q, idx) => {
                  const r = responses[q.question_version_id];
                  const isAnswered = (r?.selected_option_keys || []).length > 0;
                  const isFlagged = Boolean(r?.is_flagged);
                  const isCurrent = idx === currentIndex;
                  return (
                    <button
                      key={q.question_version_id}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      aria-label={`Question ${idx + 1}${isAnswered ? ", answered" : ""}${isFlagged ? ", flagged" : ""}`}
                      style={{
                        height: 38,
                        borderRadius: 9,
                        border: isCurrent
                          ? "2px solid var(--pt-primary)"
                          : isFlagged
                          ? "1.5px solid var(--pt-warning)"
                          : "1px solid var(--pt-border)",
                        backgroundColor: isAnswered
                          ? "var(--pt-primary-soft)"
                          : "var(--pt-surface-secondary)",
                        color: isCurrent
                          ? "var(--pt-primary-deep)"
                          : "var(--pt-text-primary)",
                        fontSize: 13,
                        fontWeight: isCurrent || isAnswered ? 600 : 500,
                        position: "relative",
                        cursor: "pointer",
                      }}
                    >
                      {idx + 1}
                      {isFlagged && (
                        <span
                          aria-hidden="true"
                          style={{
                            position: "absolute",
                            top: 3,
                            right: 3,
                            width: 6,
                            height: 6,
                            borderRadius: "50%",
                            backgroundColor: "var(--pt-warning)",
                          }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="d-flex flex-column gap-2 pt-caption" style={{ fontSize: 12 }}>
                <div className="d-flex justify-content-between">
                  <span>Answered</span>
                  <strong className="pt-tabular">{answeredCount}</strong>
                </div>
                <div className="d-flex justify-content-between">
                  <span>Unanswered</span>
                  <strong className="pt-tabular">{unansweredCount}</strong>
                </div>
                <div className="d-flex justify-content-between">
                  <span>Flagged for Review</span>
                  <strong className="pt-tabular">{flaggedCount}</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer Controls */}
      <footer
        style={{
          backgroundColor: "var(--pt-surface)",
          borderTop: "1px solid var(--pt-border)",
          padding: "14px 24px",
        }}
      >
        <div
          className="d-flex flex-wrap align-items-center justify-content-between gap-2"
          style={{ maxWidth: 1240, margin: "0 auto" }}
        >
          <button
            type="button"
            className="pt-btn pt-btn-secondary"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
          >
            <ChevronLeft size={16} aria-hidden="true" />
            <span>Previous</span>
          </button>

          <div className="d-flex gap-2">
            <button
              type="button"
              className="pt-btn pt-btn-secondary"
              onClick={() => setShowReviewModal(true)}
            >
              Review &amp; Submit
            </button>
            {currentIndex < questions.length - 1 && (
              <button
                type="button"
                className="pt-btn pt-btn-primary"
                onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
              >
                <span>Next</span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Review & Submit Confirmation Modal */}
      {showReviewModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(23, 21, 43, 0.4)",
            zIndex: 1060,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div className="pt-card" style={{ maxWidth: 460, width: "100%" }}>
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="pt-section-title" style={{ fontSize: 18 }}>Review &amp; Submit</h2>
              <button
                type="button"
                className="pt-icon-btn"
                style={{ width: 32, height: 32 }}
                onClick={() => setShowReviewModal(false)}
                aria-label="Close review modal"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="d-flex flex-column gap-2 mb-4" style={{ fontSize: 14 }}>
              <div className="d-flex justify-content-between">
                <span>Total Questions</span>
                <strong className="pt-tabular">{questions.length}</strong>
              </div>
              <div className="d-flex justify-content-between">
                <span>Answered</span>
                <strong className="pt-tabular" style={{ color: "var(--pt-success)" }}>{answeredCount}</strong>
              </div>
              <div className="d-flex justify-content-between">
                <span>Unanswered</span>
                <strong className="pt-tabular" style={{ color: unansweredCount > 0 ? "var(--pt-warning)" : undefined }}>
                  {unansweredCount}
                </strong>
              </div>
              <div className="d-flex justify-content-between">
                <span>Flagged</span>
                <strong className="pt-tabular">{flaggedCount}</strong>
              </div>
            </div>

            <p className="pt-caption mb-4">
              Once submitted, this attempt is locked and answers cannot be modified.
            </p>

            <div className="d-flex justify-content-end gap-2">
              <button
                type="button"
                className="pt-btn pt-btn-secondary"
                onClick={() => setShowReviewModal(false)}
              >
                Return to Test
              </button>
              <button
                type="button"
                className="pt-btn pt-btn-primary"
                disabled={submitting}
                onClick={handleSubmit}
              >
                {submitting ? "Submitting..." : "Confirm Submit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
