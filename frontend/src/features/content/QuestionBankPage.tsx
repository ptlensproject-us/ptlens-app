import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Download, History, Plus, Search, Upload } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { useToast } from "../../app/ToastContext";
import { extractApiErrorMessage } from "../../services/api";
import { questionsService, taxonomyService } from "../../services/endpoints";
import type {
  QuestionListItem,
  QuestionOption,
  QuestionStatus,
  QuestionType,
  QuestionVersion,
  TagDimension,
} from "../../types";

export function QuestionBankPage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole("ADMINISTRATOR");
  const isEditor = hasRole("ADMINISTRATOR", "CONTENT_EDITOR");
  const isReviewer = hasRole("ADMINISTRATOR", "REVIEWER");
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [questions, setQuestions] = useState<QuestionListItem[]>([]);
  const [dimensions, setDimensions] = useState<TagDimension[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const statusFilter = searchParams.get("status") || "";

  // Create/Edit modal state
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [stem, setStem] = useState("");
  const [questionType, setQuestionType] = useState<QuestionType>("MCQ_SINGLE");
  const [explanation, setExplanation] = useState("");
  const [referenceSource, setReferenceSource] = useState("");
  const [difficultyLabel, setDifficultyLabel] = useState("Medium");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [options, setOptions] = useState<QuestionOption[]>([
    { option_key: "A", option_text: "", is_correct: true },
    { option_key: "B", option_text: "", is_correct: false },
    { option_key: "C", option_text: "", is_correct: false },
    { option_key: "D", option_text: "", is_correct: false },
  ]);

  // Version history state
  const [historyCode, setHistoryCode] = useState<string | null>(null);
  const [versionList, setVersionList] = useState<QuestionVersion[]>([]);

  // Import state
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<{
    total_rows: number;
    valid_rows: number;
    error_count: number;
    errors: Array<{ row: number; errors: string[] }>;
  } | null>(null);

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await questionsService.list({
        status: statusFilter || undefined,
        search: search || undefined,
      });
      setQuestions(res.results);
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, showToast]);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  useEffect(() => {
    taxonomyService.listDimensions().then(setDimensions).catch(() => undefined);
  }, []);

  function openCreate() {
    setEditingId(null);
    setStem("");
    setQuestionType("MCQ_SINGLE");
    setExplanation("");
    setReferenceSource("");
    setDifficultyLabel("Medium");
    setSelectedTags([]);
    setOptions([
      { option_key: "A", option_text: "", is_correct: true },
      { option_key: "B", option_text: "", is_correct: false },
      { option_key: "C", option_text: "", is_correct: false },
      { option_key: "D", option_text: "", is_correct: false },
    ]);
    setShowEditor(true);
  }

  async function openEdit(item: QuestionListItem) {
    try {
      const detail = await questionsService.get(item.id);
      const v = detail.current_version;
      setEditingId(detail.id);
      setQuestionType(detail.question_type);
      setStem(v?.stem || "");
      setExplanation(v?.explanation || "");
      setReferenceSource(v?.reference_source || "");
      setDifficultyLabel(v?.difficulty_label || "Medium");
      setSelectedTags(v?.tags.map((t) => t.tag_value) || []);
      setOptions(
        v && v.options.length > 0
          ? v.options.map((o) => ({
              option_key: o.option_key,
              option_text: o.option_text,
              is_correct: o.is_correct,
            }))
          : [
              { option_key: "A", option_text: "", is_correct: true },
              { option_key: "B", option_text: "", is_correct: false },
            ]
      );
      setShowEditor(true);
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  async function handleSaveQuestion(e: React.FormEvent) {
    e.preventDefault();
    const validOptions = options.filter((o) => o.option_text.trim());
    try {
      if (editingId) {
        const updated = await questionsService.update(editingId, {
          question_type: questionType,
          stem,
          explanation,
          reference_source: referenceSource,
          difficulty_label: difficultyLabel,
          options: validOptions,
          tag_value_ids: selectedTags,
        });
        showToast(
          `Saved ${updated.question_code} (v${updated.latest_version_number}).`,
          "success"
        );
      } else {
        const created = await questionsService.create({
          question_type: questionType,
          stem,
          explanation,
          reference_source: referenceSource,
          difficulty_label: difficultyLabel,
          options: validOptions,
          tag_value_ids: selectedTags,
        });
        showToast(`Created ${created.question_code} draft.`, "success");
      }
      setShowEditor(false);
      await loadQuestions();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  async function handleWorkflow(item: QuestionListItem, action: "submit" | "approve" | "reject" | "retire") {
    try {
      if (action === "submit") {
        await questionsService.submitReview(item.id, "Submitted via Question Bank");
        showToast(`${item.question_code} submitted for review.`, "success");
      } else if (action === "approve") {
        await questionsService.approve(item.id, "Approved via Review Queue");
        showToast(`${item.question_code} approved and locked.`, "success");
      } else if (action === "reject") {
        const reason = window.prompt("Enter review feedback for rejection:");
        if (!reason || !reason.trim()) return;
        await questionsService.reject(item.id, reason.trim());
        showToast(`${item.question_code} returned to draft.`, "info");
      } else if (action === "retire") {
        if (!window.confirm(`Retire ${item.question_code}?`)) return;
        await questionsService.retire(item.id, "Retired by administrator");
        showToast(`${item.question_code} retired.`, "info");
      }
      await loadQuestions();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  async function openVersions(item: QuestionListItem) {
    try {
      const vers = await questionsService.versions(item.id);
      setHistoryCode(item.question_code);
      setVersionList(vers);
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  function statusPillClass(s: QuestionStatus): string {
    if (s === "APPROVED") return "pt-pill pt-pill-success";
    if (s === "REVIEW") return "pt-pill pt-pill-warning";
    if (s === "DRAFT") return "pt-pill pt-pill-accent";
    return "pt-pill";
  }

  return (
    <div>
      <div className="d-flex flex-wrap align-items-end justify-content-between gap-2 mb-4">
        <div>
          <h1 style={{ fontSize: 28, marginBottom: 6 }}>Question bank</h1>
          <p style={{ fontSize: 15, color: "var(--pt-text-secondary)", marginBottom: 0 }}>
            Versioned item authoring, review workflow, and bulk CSV/Excel import.
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <button
            type="button"
            className="pt-btn pt-btn-secondary pt-btn-sm"
            onClick={() => questionsService.downloadCsv("/questions/export/", "ptlens_questions.csv")}
          >
            <Download size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          {isEditor && (
            <button type="button" className="pt-btn pt-btn-primary pt-btn-sm" onClick={openCreate}>
              <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>New question</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="pt-card-compact mb-4">
        <div className="row g-2 align-items-center">
          <div className="col-md-6">
            <div className="position-relative">
              <Search
                size={15}
                strokeWidth={1.75}
                style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--pt-text-muted)" }}
                aria-hidden="true"
              />
              <input
                className="pt-input"
                style={{ paddingLeft: 36 }}
                placeholder="Search by code or stem"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          <div className="col-md-4">
            <select
              className="pt-input"
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                if (e.target.value) setSearchParams({ status: e.target.value });
                else setSearchParams({});
              }}
            >
              <option value="">All statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="REVIEW">In review</option>
              <option value="APPROVED">Approved</option>
              <option value="RETIRED">Retired</option>
            </select>
          </div>
          <div className="col-md-2">
            <button type="button" className="pt-btn pt-btn-secondary w-100" onClick={loadQuestions}>
              Filter
            </button>
          </div>
        </div>
      </div>

      {/* Bulk Import panel for Editors/Admins */}
      {isEditor && (
        <div className="pt-card-compact mb-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
            <div className="d-flex flex-wrap align-items-center gap-2">
              <input
                type="file"
                accept=".csv,.xlsx"
                className="form-control form-control-sm"
                style={{ maxWidth: 260 }}
                onChange={(e) => {
                  setImportFile(e.target.files?.[0] || null);
                  setImportPreview(null);
                }}
              />
              <button
                type="button"
                className="pt-btn pt-btn-secondary pt-btn-sm"
                disabled={!importFile}
                onClick={async () => {
                  if (!importFile) return;
                  try {
                    const prev = await questionsService.previewImport(importFile);
                    setImportPreview(prev);
                  } catch (err) {
                    showToast(extractApiErrorMessage(err), "error");
                  }
                }}
              >
                <Upload size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>Preview import</span>
              </button>
              {importPreview && importPreview.error_count === 0 && (
                <button
                  type="button"
                  className="pt-btn pt-btn-primary pt-btn-sm"
                  onClick={async () => {
                    if (!importFile) return;
                    try {
                      const res = await questionsService.commitImport(importFile);
                      showToast(`Imported ${res.imported_rows} questions.`, "success");
                      setImportFile(null);
                      setImportPreview(null);
                      await loadQuestions();
                    } catch (err) {
                      showToast(extractApiErrorMessage(err), "error");
                    }
                  }}
                >
                  Commit {importPreview.valid_rows} rows
                </button>
              )}
            </div>
            <button
              type="button"
              className="pt-btn pt-btn-ghost pt-btn-sm"
              onClick={() =>
                questionsService.downloadCsv("/questions/import-template/", "ptlens_questions_template.csv")
              }
            >
              Download template
            </button>
          </div>
          {importPreview && (
            <div className="mt-2" style={{ fontSize: 13 }}>
              <span className="pt-mono">
                Rows: {importPreview.total_rows} · Valid: {importPreview.valid_rows} · Errors: {importPreview.error_count}
              </span>
              {importPreview.errors.length > 0 && (
                <div className="pt-field-error mt-1">
                  Row {importPreview.errors[0].row}: {importPreview.errors[0].errors.join(", ")}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Question Table */}
      <div className="pt-card p-0 overflow-hidden">
        <div className="table-responsive">
          <table className="pt-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Stem preview</th>
                <th>Version</th>
                <th>Status</th>
                <th>Tags</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-4" style={{ color: "var(--pt-text-muted)" }}>
                    Loading questions...
                  </td>
                </tr>
              ) : questions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-4" style={{ color: "var(--pt-text-muted)" }}>
                    No questions found.
                  </td>
                </tr>
              ) : (
                questions.map((q) => (
                  <tr key={q.id}>
                    <td className="pt-mono" style={{ fontWeight: 500, fontSize: 12 }}>
                      {q.question_code}
                    </td>
                    <td style={{ maxWidth: 360 }}>{q.stem_preview}</td>
                    <td>
                      <span className="pt-seq-tag">v{q.current_version_number}</span>
                    </td>
                    <td>
                      <span className={statusPillClass(q.status)}>{q.status}</span>
                    </td>
                    <td>
                      <div className="d-flex flex-wrap gap-1">
                        {q.tags.slice(0, 3).map((t) => (
                          <span key={t.id} className="pt-pill" style={{ fontSize: 11 }}>
                            {t.label}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <div className="d-flex flex-wrap gap-1">
                        {isEditor && q.status !== "RETIRED" && (
                          <button type="button" className="pt-btn pt-btn-ghost pt-btn-sm" onClick={() => openEdit(q)}>
                            Edit
                          </button>
                        )}
                        {isEditor && q.status === "DRAFT" && (
                          <button type="button" className="pt-btn pt-btn-secondary pt-btn-sm" onClick={() => handleWorkflow(q, "submit")}>
                            Submit
                          </button>
                        )}
                        {isReviewer && q.status === "REVIEW" && (
                          <>
                            <button type="button" className="pt-btn pt-btn-primary pt-btn-sm" onClick={() => handleWorkflow(q, "approve")}>
                              Approve
                            </button>
                            <button type="button" className="pt-btn pt-btn-secondary pt-btn-sm" onClick={() => handleWorkflow(q, "reject")}>
                              Reject
                            </button>
                          </>
                        )}
                        {isAdmin && q.status !== "RETIRED" && (
                          <button type="button" className="pt-btn pt-btn-ghost pt-btn-sm" onClick={() => handleWorkflow(q, "retire")}>
                            Retire
                          </button>
                        )}
                        <button
                          type="button"
                          className="pt-btn pt-btn-ghost pt-btn-sm"
                          aria-label={`View versions for ${q.question_code}`}
                          onClick={() => openVersions(q)}
                        >
                          <History size={14} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create/Edit Question Inline Drawer/Card */}
      {showEditor && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.45)", zIndex: 1090 }}
        >
          <div className="pt-card" style={{ maxWidth: 680, width: "100%", maxHeight: "90vh", overflowY: "auto" }}>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h2 style={{ fontSize: 20, marginBottom: 0 }}>
                {editingId ? "Edit question (forks new version if locked)" : "Create draft question"}
              </h2>
              <button type="button" className="pt-btn pt-btn-ghost pt-btn-sm" onClick={() => setShowEditor(false)}>
                Close
              </button>
            </div>
            <form onSubmit={handleSaveQuestion}>
              <div className="row g-2 mb-3">
                <div className="col-sm-6">
                  <label className="pt-label">Question type</label>
                  <select
                    className="pt-input"
                    value={questionType}
                    onChange={(e) => setQuestionType(e.target.value as QuestionType)}
                  >
                    <option value="MCQ_SINGLE">Multiple choice (single)</option>
                    <option value="MCQ_MULTI">Multiple choice (multiple)</option>
                    <option value="TRUE_FALSE">True / False</option>
                  </select>
                </div>
                <div className="col-sm-6">
                  <label className="pt-label">Difficulty</label>
                  <input
                    className="pt-input"
                    value={difficultyLabel}
                    onChange={(e) => setDifficultyLabel(e.target.value)}
                  />
                </div>
              </div>

              <div className="mb-3">
                <label className="pt-label">Question stem</label>
                <textarea
                  className="pt-input"
                  rows={3}
                  value={stem}
                  onChange={(e) => setStem(e.target.value)}
                  required
                />
              </div>

              <div className="mb-3">
                <div className="pt-label">Answer options (select correct answer)</div>
                {options.map((opt, idx) => (
                  <div key={opt.option_key} className="d-flex align-items-center gap-2 mb-2">
                    <input
                      type={questionType === "MCQ_MULTI" ? "checkbox" : "radio"}
                      name="correct_option"
                      checked={opt.is_correct}
                      onChange={() => {
                        setOptions((prev) =>
                          prev.map((o, i) =>
                            questionType === "MCQ_MULTI"
                              ? i === idx ? { ...o, is_correct: !o.is_correct } : o
                              : { ...o, is_correct: i === idx }
                          )
                        );
                      }}
                    />
                    <span className="pt-seq-tag">{opt.option_key}</span>
                    <input
                      className="pt-input"
                      placeholder={`Option ${opt.option_key}`}
                      value={opt.option_text}
                      onChange={(e) => {
                        const val = e.target.value;
                        setOptions((prev) =>
                          prev.map((o, i) => (i === idx ? { ...o, option_text: val } : o))
                        );
                      }}
                    />
                  </div>
                ))}
              </div>

              <div className="mb-3">
                <label className="pt-label">Explanation / rationale</label>
                <textarea
                  className="pt-input"
                  rows={2}
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                />
              </div>

              <div className="mb-3">
                <label className="pt-label">Reference / source</label>
                <input
                  className="pt-input"
                  value={referenceSource}
                  onChange={(e) => setReferenceSource(e.target.value)}
                />
              </div>

              <div className="mb-4">
                <div className="pt-label">Tags</div>
                <div className="d-flex flex-wrap gap-2">
                  {dimensions.flatMap((dim) =>
                    dim.values.map((v) => {
                      const active = selectedTags.includes(v.id);
                      return (
                        <button
                          key={v.id}
                          type="button"
                          className={`pt-pill ${active ? "pt-pill-accent" : ""}`}
                          style={{ cursor: "pointer" }}
                          onClick={() => {
                            setSelectedTags((prev) =>
                              prev.includes(v.id) ? prev.filter((id) => id !== v.id) : [...prev, v.id]
                            );
                          }}
                        >
                          {dim.name}: {v.label}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="d-flex justify-content-end gap-2">
                <button type="button" className="pt-btn pt-btn-secondary" onClick={() => setShowEditor(false)}>
                  Cancel
                </button>
                <button type="submit" className="pt-btn pt-btn-primary">
                  Save question
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Version History Modal */}
      {historyCode && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.45)", zIndex: 1090 }}
        >
          <div className="pt-card" style={{ maxWidth: 640, width: "100%", maxHeight: "85vh", overflowY: "auto" }}>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h2 style={{ fontSize: 18, marginBottom: 0 }}>Version history — {historyCode}</h2>
              <button type="button" className="pt-btn pt-btn-ghost pt-btn-sm" onClick={() => setHistoryCode(null)}>
                Close
              </button>
            </div>
            <div className="d-flex flex-column gap-3">
              {versionList.map((v) => (
                <div key={v.id} className="pt-card-compact">
                  <div className="d-flex align-items-center gap-2 mb-2">
                    <span className="pt-seq-tag">v{v.version_number}</span>
                    <span className={statusPillClass(v.status)}>{v.status}</span>
                    {v.is_locked && <span className="pt-pill">Immutable</span>}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>{v.stem}</div>
                  <div className="pt-mono mt-1" style={{ fontSize: 11, color: "var(--pt-text-muted)" }}>
                    Created: {new Date(v.created_at).toISOString().slice(0, 19)} UTC
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
