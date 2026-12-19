import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Send } from "lucide-react";
import { useToast } from "../../app/ToastContext";
import { extractApiErrorMessage } from "../../services/api";
import { eventsService } from "../../services/endpoints";
import type { AssessmentEvent, AssessmentEventType } from "../../types";

const EVENT_TYPES: AssessmentEventType[] = [
  "QUESTION_VIEWED",
  "ANSWER_SELECTED",
  "ANSWER_CHANGED",
  "QUESTION_FLAGGED",
  "QUESTION_UNFLAGGED",
  "QUESTION_REVISITED",
];

function createSamplePayload(type: AssessmentEventType): Record<string, unknown> {
  switch (type) {
    case "ANSWER_SELECTED":
      return { selected_option: "B" };
    case "ANSWER_CHANGED":
      return { previous_option: "B", selected_option: "D" };
    case "QUESTION_FLAGGED":
      return { flag_reason: "review_later" };
    case "QUESTION_UNFLAGGED":
      return { flag_cleared: true };
    case "QUESTION_REVISITED":
      return { visit_index: 2 };
    default:
      return { view_source: "poc_sandbox" };
  }
}

export function EventCapturePage() {
  const { showToast } = useToast();
  const [events, setEvents] = useState<AssessmentEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [eventType, setEventType] = useState<AssessmentEventType>("ANSWER_SELECTED");
  const [clientEventId, setClientEventId] = useState(`poc-${Date.now().toString(36)}`);
  const [sequenceNumber, setSequenceNumber] = useState(1);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await eventsService.list();
      setEvents(res.results);
      if (res.results.length > 0) {
        const maxSeq = Math.max(...res.results.map((e) => e.sequence_number));
        setSequenceNumber(maxSeq + 1);
      }
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await eventsService.create({
        client_event_id: clientEventId.trim(),
        event_type: eventType,
        attempt_id: null,
        question_id: null,
        client_timestamp: new Date().toISOString(),
        sequence_number: sequenceNumber,
        payload: createSamplePayload(eventType),
      });
      showToast(`Recorded ${created.event_type} (#${created.sequence_number}).`, "success");
      setClientEventId(`poc-${Date.now().toString(36)}`);
      await loadEvents();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <div className="d-flex flex-wrap align-items-end justify-content-between gap-2 mb-4">
        <div>
          <h1 style={{ fontSize: 28, marginBottom: 6 }}>Event capture sandbox</h1>
          <p style={{ fontSize: 15, color: "var(--pt-text-secondary)", marginBottom: 0 }}>
            Proof of concept for append-only assessment telemetry ingestion and idempotency.
          </p>
        </div>
        <button
          type="button"
          className="pt-btn pt-btn-secondary pt-btn-sm"
          onClick={loadEvents}
          disabled={loading}
        >
          <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>Refresh stream</span>
        </button>
      </div>

      <div className="pt-card mb-4">
        <h2 style={{ fontSize: 16, marginBottom: 14 }}>Submit telemetry event</h2>
        <form onSubmit={handleSubmit} className="row g-3 align-items-end">
          <div className="col-md-4">
            <label htmlFor="evt-type" className="pt-label">Event type</label>
            <select
              id="evt-type"
              className="pt-input"
              value={eventType}
              onChange={(e) => setEventType(e.target.value as AssessmentEventType)}
            >
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="col-md-4">
            <label htmlFor="evt-client-id" className="pt-label">Client event ID</label>
            <input
              id="evt-client-id"
              className="pt-input pt-mono"
              value={clientEventId}
              onChange={(e) => setClientEventId(e.target.value)}
              required
            />
          </div>
          <div className="col-md-2">
            <label htmlFor="evt-seq" className="pt-label">Sequence</label>
            <input
              id="evt-seq"
              type="number"
              min={1}
              className="pt-input pt-mono"
              value={sequenceNumber}
              onChange={(e) => setSequenceNumber(Number(e.target.value) || 1)}
              required
            />
          </div>
          <div className="col-md-2">
            <button type="submit" disabled={submitting} className="pt-btn pt-btn-primary w-100">
              <Send size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>{submitting ? "Sending" : "Send"}</span>
            </button>
          </div>
        </form>
      </div>

      <div className="pt-card p-0 overflow-hidden">
        <div
          className="d-flex align-items-center justify-content-between px-4 py-3"
          style={{ borderBottom: "1px solid var(--pt-border)" }}
        >
          <span style={{ fontWeight: 500, fontSize: 15 }}>Persisted events</span>
          <span className="pt-mono" style={{ fontSize: 12, color: "var(--pt-text-muted)" }}>
            {events.length} shown
          </span>
        </div>

        <div className="table-responsive">
          <table className="pt-table">
            <thead>
              <tr>
                <th>Seq</th>
                <th>Event type</th>
                <th>Client event ID</th>
                <th>Payload</th>
                <th>Server received (UTC)</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="text-center py-4" style={{ color: "var(--pt-text-muted)" }}>
                    Loading event stream...
                  </td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-4" style={{ color: "var(--pt-text-muted)" }}>
                    No events recorded yet. Submit a sample event above to verify persistence.
                  </td>
                </tr>
              ) : (
                events.map((evt) => (
                  <tr key={evt.id}>
                    <td>
                      <span className="pt-seq-tag">
                        #{String(evt.sequence_number).padStart(2, "0")}
                      </span>
                    </td>
                    <td className="pt-mono" style={{ fontWeight: 500, fontSize: 12 }}>
                      {evt.event_type}
                    </td>
                    <td className="pt-mono" style={{ fontSize: 12, color: "var(--pt-text-secondary)" }}>
                      {evt.client_event_id}
                    </td>
                    <td className="pt-mono" style={{ fontSize: 12, color: "var(--pt-text-secondary)" }}>
                      {JSON.stringify(evt.payload)}
                    </td>
                    <td className="pt-mono" style={{ fontSize: 12, color: "var(--pt-text-muted)", whiteSpace: "nowrap" }}>
                      {new Date(evt.server_received_at).toISOString().replace("T", " ").slice(0, 19)}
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
