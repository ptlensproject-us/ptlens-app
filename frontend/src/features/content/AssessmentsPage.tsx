import { useCallback, useEffect, useState } from "react";
import { Lock, Plus, Send } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { useToast } from "../../app/ToastContext";
import { extractApiErrorMessage } from "../../services/api";
import { assessmentsService, questionsService } from "../../services/endpoints";
import type { AssessmentListItem, QuestionListItem } from "../../types";

export function AssessmentsPage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole("ADMINISTRATOR");
  const { showToast } = useToast();

  const [assessments, setAssessments] = useState<AssessmentListItem[]>([]);
  const [approvedQuestions, setApprovedQuestions] = useState<QuestionListItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [showBuilder, setShowBuilder] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [instructions, setInstructions] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [permittedAttempts, setPermittedAttempts] = useState(1);
  const [randomizeQuestions, setRandomizeQuestions] = useState(true);
  const [randomizeOptions, setRandomizeOptions] = useState(true);
  const [selectedVersionIds, setSelectedVersionIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [asmList, qRes] = await Promise.all([
        assessmentsService.list(),
        questionsService.list({ status: "APPROVED" }),
      ]);
      setAssessments(asmList);
      setApprovedQuestions(qRes.results);
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await assessmentsService.create({
        title: title.trim(),
        description,
        instructions,
        duration_minutes: durationMinutes || null,
        permitted_attempts: permittedAttempts,
        randomize_questions: randomizeQuestions,
        randomize_options: randomizeOptions,
        report_release_mode: "IMMEDIATE",
        question_version_ids: selectedVersionIds,
      });
      showToast(`Created assessment ${created.code}.`, "success");
      setShowBuilder(false);
      setTitle("");
      setDescription("");
      setInstructions("");
      setSelectedVersionIds([]);
      await load();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  async function handlePublish(asm: AssessmentListItem) {
    if (!window.confirm(`Publish ${asm.code}? Published versions become immutable.`)) return;
    try {
      await assessmentsService.publish(asm.id);
      showToast(`${asm.code} published and locked.`, "success");
      await load();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  return (
    <div>
      <div className="d-flex flex-wrap align-items-end justify-content-between gap-2 mb-4">
        <div>
          <h1 style={{ fontSize: 28, marginBottom: 6 }}>Assessment builder</h1>
          <p style={{ fontSize: 15, color: "var(--pt-text-secondary)", marginBottom: 0 }}>
            Compose and publish immutable assessment versions from approved questions.
          </p>
        </div>
        {isAdmin && (
          <button type="button" className="pt-btn pt-btn-primary pt-btn-sm" onClick={() => setShowBuilder(true)}>
            <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>New assessment</span>
          </button>
        )}
      </div>

      <div className="pt-card p-0 overflow-hidden">
        <div className="table-responsive">
          <table className="pt-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Title</th>
                <th>Version</th>
                <th>Questions</th>
                <th>Duration</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-4" style={{ color: "var(--pt-text-muted)" }}>
                    Loading assessments...
                  </td>
                </tr>
              ) : assessments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-4" style={{ color: "var(--pt-text-muted)" }}>
                    No assessments created yet.
                  </td>
                </tr>
              ) : (
                assessments.map((a) => (
                  <tr key={a.id}>
                    <td className="pt-mono" style={{ fontWeight: 500, fontSize: 12 }}>{a.code}</td>
                    <td style={{ fontWeight: 500 }}>{a.title}</td>
                    <td><span className="pt-seq-tag">v{a.latest_version_number}</span></td>
                    <td className="pt-tabular">{a.question_count}</td>
                    <td className="pt-tabular">{a.duration_minutes ? `${a.duration_minutes} min` : "Untimed"}</td>
                    <td>
                      <span className={`pt-pill ${a.status === "PUBLISHED" ? "pt-pill-success" : "pt-pill-accent"}`}>
                        {a.status === "PUBLISHED" && <Lock size={11} strokeWidth={1.75} aria-hidden="true" />}
                        {a.status}
                      </span>
                    </td>
                    <td>
                      {isAdmin && a.status === "DRAFT" && (
                        <button type="button" className="pt-btn pt-btn-primary pt-btn-sm" onClick={() => handlePublish(a)}>
                          <Send size={13} strokeWidth={1.75} aria-hidden="true" />
                          <span>Publish</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showBuilder && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.45)", zIndex: 1090 }}
        >
          <div className="pt-card" style={{ maxWidth: 680, width: "100%", maxHeight: "90vh", overflowY: "auto" }}>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h2 style={{ fontSize: 20, marginBottom: 0 }}>Create assessment</h2>
              <button type="button" className="pt-btn pt-btn-ghost pt-btn-sm" onClick={() => setShowBuilder(false)}>
                Close
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="mb-3">
                <label className="pt-label">Assessment title</label>
                <input className="pt-input" value={title} onChange={(e) => setTitle(e.target.value)} required />
              </div>
              <div className="mb-3">
                <label className="pt-label">Description</label>
                <textarea className="pt-input" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
              <div className="mb-3">
                <label className="pt-label">Candidate instructions</label>
                <textarea className="pt-input" rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)} />
              </div>
              <div className="row g-2 mb-3">
                <div className="col-sm-6">
                  <label className="pt-label">Duration (minutes)</label>
                  <input type="number" min={1} className="pt-input" value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} />
                </div>
                <div className="col-sm-6">
                  <label className="pt-label">Permitted attempts</label>
                  <input type="number" min={1} className="pt-input" value={permittedAttempts} onChange={(e) => setPermittedAttempts(Number(e.target.value))} />
                </div>
              </div>
              <div className="d-flex gap-4 mb-3">
                <div className="form-check">
                  <input id="rand-q" type="checkbox" className="form-check-input" checked={randomizeQuestions} onChange={(e) => setRandomizeQuestions(e.target.checked)} />
                  <label htmlFor="rand-q" className="form-check-label" style={{ fontSize: 13 }}>Randomize questions</label>
                </div>
                <div className="form-check">
                  <input id="rand-o" type="checkbox" className="form-check-input" checked={randomizeOptions} onChange={(e) => setRandomizeOptions(e.target.checked)} />
                  <label htmlFor="rand-o" className="form-check-label" style={{ fontSize: 13 }}>Randomize options</label>
                </div>
              </div>

              <div className="mb-4">
                <div className="pt-label">Select approved question versions ({selectedVersionIds.length} selected)</div>
                {approvedQuestions.length === 0 ? (
                  <div style={{ fontSize: 13, color: "var(--pt-text-muted)" }}>
                    No approved questions available yet. Approve questions in the Question Bank first.
                  </div>
                ) : (
                  <div className="d-flex flex-column gap-2" style={{ maxHeight: 200, overflowY: "auto" }}>
                    {approvedQuestions.map((q) => {
                      const qvId = q.published_version_id || q.current_version_id;
                      if (!qvId) return null;
                      const checked = selectedVersionIds.includes(qvId);
                      return (
                        <label
                          key={q.id}
                          className="d-flex align-items-center gap-2 p-2"
                          style={{ border: "1px solid var(--pt-border)", borderRadius: 8, cursor: "pointer" }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setSelectedVersionIds((prev) =>
                                prev.includes(qvId) ? prev.filter((id) => id !== qvId) : [...prev, qvId]
                              );
                            }}
                          />
                          <span className="pt-seq-tag">{q.question_code}</span>
                          <span style={{ fontSize: 13 }}>{q.stem_preview}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="d-flex justify-content-end gap-2">
                <button type="button" className="pt-btn pt-btn-secondary" onClick={() => setShowBuilder(false)}>Cancel</button>
                <button type="submit" className="pt-btn pt-btn-primary">Create draft</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
