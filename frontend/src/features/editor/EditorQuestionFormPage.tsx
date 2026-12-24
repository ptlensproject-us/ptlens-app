import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Eye,
  Paperclip,
  Plus,
  Save,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { useToast } from "../../app/ToastContext";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { questionsService, taxonomyService } from "../../services/endpoints";
import type {
  QuestionDetail,
  QuestionOption,
  QuestionType,
  TagDimension,
} from "../../types";

const OPTION_KEYS = ["A", "B", "C", "D", "E", "F", "G", "H"];

export function EditorQuestionFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const [detail, setDetail] = useState<QuestionDetail | null>(null);
  const [dimensions, setDimensions] = useState<TagDimension[]>([]);

  const [questionType, setQuestionType] = useState<QuestionType>("MCQ_SINGLE");
  const [stem, setStem] = useState("");
  const [description, setDescription] = useState("");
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
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    taxonomyService.listDimensions().then(setDimensions).catch(() => undefined);
  }, []);

  const loadQuestion = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const q = await questionsService.get(id);
      setDetail(q);
      const v = q.current_version;
      setQuestionType(q.question_type);
      setStem(v?.stem || "");
      setDescription(v?.description || "");
      setExplanation(v?.explanation || "");
      setReferenceSource(v?.reference_source || "");
      setDifficultyLabel(v?.difficulty_label || "Medium");
      setSelectedTags(v?.tags.map((t) => t.tag_value) || []);
      setOptions(
        v && v.options.length > 0
          ? v.options.map((o, idx) => ({
              option_key: o.option_key || OPTION_KEYS[idx] || String(idx + 1),
              option_text: o.option_text,
              is_correct: o.is_correct,
            }))
          : [
              { option_key: "A", option_text: "", is_correct: true },
              { option_key: "B", option_text: "", is_correct: false },
            ]
      );
      setDirty(false);
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    loadQuestion();
  }, [loadQuestion]);

  useEffect(() => {
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [dirty]);

  function rekey(next: QuestionOption[]): QuestionOption[] {
    return next.map((opt, idx) => ({ ...opt, option_key: OPTION_KEYS[idx] || String(idx + 1) }));
  }

  function addOption() {
    if (options.length >= OPTION_KEYS.length) return;
    setOptions((prev) => rekey([...prev, { option_key: "", option_text: "", is_correct: false }]));
    setDirty(true);
  }

  function removeOption(idx: number) {
    if (options.length <= 2) return;
    setOptions((prev) => rekey(prev.filter((_, i) => i !== idx)));
    setDirty(true);
  }

  function moveOption(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= options.length) return;
    setOptions((prev) => {
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[target];
      copy[target] = temp;
      return rekey(copy);
    });
    setDirty(true);
  }

  function toggleCorrect(idx: number) {
    setOptions((prev) =>
      prev.map((opt, i) => {
        if (questionType === "MCQ_MULTI") {
          return i === idx ? { ...opt, is_correct: !opt.is_correct } : opt;
        }
        return { ...opt, is_correct: i === idx };
      })
    );
    setDirty(true);
  }

  function toggleTag(dim: TagDimension, tagId: string) {
    setSelectedTags((prev) => {
      if (prev.includes(tagId)) return prev.filter((t) => t !== tagId);
      if (dim.selection_mode === "SINGLE") {
        const sameDimIds = new Set(dim.values.map((v) => v.id));
        return [...prev.filter((t) => !sameDimIds.has(t)), tagId];
      }
      return [...prev, tagId];
    });
    setDirty(true);
  }

  function validateForm(): QuestionOption[] | null {
    const nextErrors: Record<string, string> = {};
    if (!stem.trim()) nextErrors.stem = "Question stem is required.";
    const filledOptions = options.filter((o) => o.option_text.trim());
    if (filledOptions.length < 2) nextErrors.options = "Provide at least two answer options.";
    if (!filledOptions.some((o) => o.is_correct)) {
      nextErrors.correct = "Mark at least one correct answer.";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length > 0 ? null : filledOptions;
  }

  async function saveQuestion(submitAfter: boolean) {
    const validOptions = validateForm();
    if (!validOptions) return;

    setSaving(true);
    try {
      const payload = {
        question_type: questionType,
        stem: stem.trim(),
        description: description.trim(),
        explanation: explanation.trim(),
        reference_source: referenceSource.trim(),
        difficulty_label: difficultyLabel,
        options: validOptions,
        tag_value_ids: selectedTags,
      };
      const saved = isEditing && id
        ? await questionsService.update(id, payload)
        : await questionsService.create(payload);

      setDetail(saved);
      setDirty(false);

      if (submitAfter) {
        const submitted = await questionsService.submitReview(saved.id, "Submitted for editorial review.");
        showToast(`${submitted.question_code} submitted for review.`, "success");
        navigate("/app/editor/submissions");
        return;
      }

      showToast(
        isEditing
          ? `Saved ${saved.question_code} (v${saved.latest_version_number}).`
          : `Created draft ${saved.question_code}.`,
        "success"
      );
      if (!isEditing) {
        navigate(`/app/editor/questions/${saved.id}`, { replace: true });
      }
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !id) return;
    setUploading(true);
    try {
      const asset = await questionsService.uploadAsset(id, file);
      showToast(`Uploaded ${asset.original_filename}.`, "success");
      await loadQuestion();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  const isRetired = detail?.status === "RETIRED";
  const isApproved = detail?.status === "APPROVED";

  if (loading) {
    return (
      <div className="pt-card d-flex flex-column gap-3">
        <Skeleton width="40%" height={26} />
        <Skeleton width="100%" height={90} />
        <Skeleton width="100%" height={180} />
      </div>
    );
  }

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div className="d-flex align-items-center gap-3">
          <Link to="/app/editor/questions" className="pt-icon-btn" aria-label="Back to Question Bank">
            <ArrowLeft size={16} aria-hidden="true" />
          </Link>
          <div>
            <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>
              {isEditing ? `Question ${detail?.question_code || ""}` : "Create Question"}
            </h1>
            <p className="pt-caption mb-0">
              {isEditing
                ? `Status: ${detail?.status} · Version v${detail?.latest_version_number}`
                : "Author a new draft question, configure answer options, tags, and submit for review."}
            </p>
          </div>
        </div>
        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-1"
            onClick={() => setShowPreview(true)}
          >
            <Eye size={14} aria-hidden="true" /> Preview
          </button>
        </div>
      </div>

      {isApproved && (
        <div className="p-3 rounded small" style={{ background: "var(--pt-warning-bg)", color: "var(--pt-warning)" }}>
          This question has an approved locked version. Saving edits will automatically create a new working draft version while preserving the historical version.
        </div>
      )}

      {isRetired && (
        <div className="p-3 rounded small" style={{ background: "var(--pt-surface-secondary)", color: "var(--pt-text-secondary)" }}>
          This question is retired and cannot be edited.
        </div>
      )}

      <div className="row g-3">
        <div className="col-12 col-lg-8 d-flex flex-column" style={{ gap: 16 }}>
          {/* Basic Information */}
          <div className="pt-card d-flex flex-column" style={{ gap: 14 }}>
            <h2 className="pt-section-title mb-0" style={{ fontSize: 16 }}>Basic Information</h2>
            <div className="row g-2">
              <div className="col-sm-6">
                <label className="form-label small fw-medium mb-1" htmlFor="q-type">Question Type</label>
                <select
                  id="q-type"
                  disabled={isRetired}
                  className="form-select form-select-sm"
                  value={questionType}
                  onChange={(e) => {
                    setQuestionType(e.target.value as QuestionType);
                    setDirty(true);
                  }}
                >
                  <option value="MCQ_SINGLE">Multiple Choice (Single Answer)</option>
                  <option value="MCQ_MULTI">Multiple Choice (Multiple Answers)</option>
                  <option value="TRUE_FALSE">True / False</option>
                </select>
              </div>
              <div className="col-sm-6">
                <label className="form-label small fw-medium mb-1" htmlFor="q-diff">Difficulty</label>
                <select
                  id="q-diff"
                  disabled={isRetired}
                  className="form-select form-select-sm"
                  value={difficultyLabel}
                  onChange={(e) => {
                    setDifficultyLabel(e.target.value);
                    setDirty(true);
                  }}
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
              </div>
            </div>

            <div>
              <label className="form-label small fw-medium mb-1" htmlFor="q-stem">Question Stem *</label>
              <textarea
                id="q-stem"
                rows={4}
                disabled={isRetired}
                className={`form-control form-control-sm ${errors.stem ? "is-invalid" : ""}`}
                placeholder="Write the clinical scenario or question prompt..."
                value={stem}
                onChange={(e) => {
                  setStem(e.target.value);
                  setDirty(true);
                  if (errors.stem) setErrors((p) => ({ ...p, stem: "" }));
                }}
              />
              {errors.stem && <div className="invalid-feedback d-block">{errors.stem}</div>}
            </div>

            <div>
              <label className="form-label small fw-medium mb-1" htmlFor="q-desc">Instructions / Context (optional)</label>
              <textarea
                id="q-desc"
                rows={2}
                disabled={isRetired}
                className="form-control form-control-sm"
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setDirty(true);
                }}
              />
            </div>
          </div>

          {/* Answer Options */}
          <div className="pt-card d-flex flex-column" style={{ gap: 12 }}>
            <div className="d-flex align-items-center justify-content-between">
              <h2 className="pt-section-title mb-0" style={{ fontSize: 16 }}>Answer Options</h2>
              {!isRetired && options.length < OPTION_KEYS.length && (
                <button type="button" className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1" onClick={addOption}>
                  <Plus size={13} aria-hidden="true" /> Add option
                </button>
              )}
            </div>
            {(errors.options || errors.correct) && (
              <div className="small" style={{ color: "var(--pt-danger)" }}>
                {errors.options || errors.correct}
              </div>
            )}
            {options.map((opt, idx) => (
              <div key={idx} className="d-flex align-items-center gap-2">
                <input
                  type={questionType === "MCQ_MULTI" ? "checkbox" : "radio"}
                  name="correct-option"
                  disabled={isRetired}
                  checked={opt.is_correct}
                  onChange={() => toggleCorrect(idx)}
                  aria-label={`Mark option ${opt.option_key} as correct`}
                />
                <span className="fw-semibold small" style={{ width: 20 }}>{opt.option_key}</span>
                <input
                  type="text"
                  disabled={isRetired}
                  className="form-control form-control-sm"
                  placeholder={`Option ${opt.option_key} text`}
                  value={opt.option_text}
                  onChange={(e) => {
                    const val = e.target.value;
                    setOptions((prev) => prev.map((o, i) => (i === idx ? { ...o, option_text: val } : o)));
                    setDirty(true);
                  }}
                />
                {!isRetired && (
                  <div className="d-inline-flex gap-1">
                    <button type="button" className="pt-icon-btn" style={{ width: 28, height: 28 }} disabled={idx === 0} onClick={() => moveOption(idx, -1)} aria-label="Move up">
                      <ArrowUp size={13} aria-hidden="true" />
                    </button>
                    <button type="button" className="pt-icon-btn" style={{ width: 28, height: 28 }} disabled={idx === options.length - 1} onClick={() => moveOption(idx, 1)} aria-label="Move down">
                      <ArrowDown size={13} aria-hidden="true" />
                    </button>
                    <button type="button" className="pt-icon-btn" style={{ width: 28, height: 28, color: "var(--pt-danger)" }} disabled={options.length <= 2} onClick={() => removeOption(idx)} aria-label="Remove option">
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Explanation & References */}
          <div className="pt-card d-flex flex-column" style={{ gap: 12 }}>
            <h2 className="pt-section-title mb-0" style={{ fontSize: 16 }}>Explanation & Rationale</h2>
            <div>
              <label className="form-label small fw-medium mb-1" htmlFor="q-expl">Correct Answer Explanation</label>
              <textarea
                id="q-expl"
                rows={3}
                disabled={isRetired}
                className="form-control form-control-sm"
                value={explanation}
                onChange={(e) => {
                  setExplanation(e.target.value);
                  setDirty(true);
                }}
              />
            </div>
            <div>
              <label className="form-label small fw-medium mb-1" htmlFor="q-ref">Supporting References</label>
              <input
                id="q-ref"
                type="text"
                disabled={isRetired}
                className="form-control form-control-sm"
                value={referenceSource}
                onChange={(e) => {
                  setReferenceSource(e.target.value);
                  setDirty(true);
                }}
              />
            </div>
          </div>

          {/* Media Attachment */}
          <div className="pt-card d-flex flex-column" style={{ gap: 10 }}>
            <h2 className="pt-section-title mb-0" style={{ fontSize: 16 }}>Question Media</h2>
            {isEditing && !isRetired ? (
              <label className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-2" style={{ width: "fit-content" }}>
                <Paperclip size={14} aria-hidden="true" />
                <span>{uploading ? "Uploading..." : "Attach PNG, JPEG, WebP or PDF (≤ 5 MB)"}</span>
                <input type="file" hidden accept=".png,.jpg,.jpeg,.webp,.pdf" onChange={handleFileUpload} disabled={uploading} />
              </label>
            ) : (
              <p className="pt-caption mb-0">Save the draft first to attach supporting media files.</p>
            )}
          </div>
        </div>

        {/* Right sidebar: Taxonomy + Actions + Review Feedback */}
        <div className="col-12 col-lg-4 d-flex flex-column" style={{ gap: 16 }}>
          <div className="pt-card d-flex flex-column" style={{ gap: 12 }}>
            <h2 className="pt-section-title mb-0" style={{ fontSize: 16 }}>Taxonomy & Tags</h2>
            {dimensions.length === 0 ? (
              <p className="pt-caption mb-0">No taxonomy dimensions configured yet.</p>
            ) : (
              dimensions.filter((d) => d.is_active).map((dim) => (
                <div key={dim.id}>
                  <div className="small fw-medium mb-1">
                    {dim.name}{" "}
                    {dim.is_required_for_publish && (
                      <span style={{ color: "var(--pt-danger)" }}>*</span>
                    )}
                    <span className="pt-caption ms-1">({dim.selection_mode})</span>
                  </div>
                  <div className="d-flex flex-wrap gap-1">
                    {dim.values.filter((v) => v.is_active).map((v) => {
                      const active = selectedTags.includes(v.id);
                      return (
                        <button
                          key={v.id}
                          type="button"
                          disabled={isRetired}
                          className="btn btn-sm"
                          style={{
                            fontSize: 12,
                            padding: "2px 9px",
                            borderRadius: 999,
                            border: "1px solid var(--pt-border)",
                            background: active ? "var(--pt-primary)" : "var(--pt-surface)",
                            color: active ? "#fff" : "var(--pt-text-secondary)",
                          }}
                          onClick={() => toggleTag(dim, v.id)}
                        >
                          {v.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {detail && detail.review_comments.length > 0 && (
            <div className="pt-card d-flex flex-column" style={{ gap: 10 }}>
              <h2 className="pt-section-title mb-0" style={{ fontSize: 16 }}>Reviewer Feedback</h2>
              {detail.review_comments.map((c) => (
                <div key={c.id} className="p-2 rounded" style={{ background: "var(--pt-surface-secondary)", fontSize: 12.5 }}>
                  <div className="fw-semibold">{c.action} · v{c.version_number}</div>
                  <div>{c.comment || "—"}</div>
                  <div className="pt-caption">{c.author_email || "Reviewer"}</div>
                </div>
              ))}
            </div>
          )}

          {!isRetired && (
            <div className="pt-card d-flex flex-column gap-2">
              <button
                type="button"
                className="btn btn-outline-secondary d-inline-flex align-items-center justify-content-center gap-2"
                disabled={saving}
                onClick={() => saveQuestion(false)}
              >
                <Save size={15} aria-hidden="true" />
                {saving ? "Saving..." : "Save as Draft"}
              </button>
              <button
                type="button"
                className="btn btn-primary d-inline-flex align-items-center justify-content-center gap-2"
                style={{ background: "var(--pt-primary)", borderColor: "var(--pt-primary)" }}
                disabled={saving}
                onClick={() => saveQuestion(true)}
              >
                <Send size={15} aria-hidden="true" />
                Submit for Review
              </button>
              <Link to="/app/editor/questions" className="btn btn-link btn-sm text-decoration-none text-muted">
                Cancel
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Preview Modal */}
      {showPreview && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ background: "rgba(23, 21, 43, 0.45)", zIndex: 1050 }}
          role="dialog"
          aria-modal="true"
        >
          <div className="pt-card w-100" style={{ maxWidth: 620, maxHeight: "85vh", overflowY: "auto" }}>
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="pt-section-title mb-0" style={{ fontSize: 18 }}>Question Preview</h2>
              <button type="button" className="pt-icon-btn" style={{ width: 32, height: 32 }} onClick={() => setShowPreview(false)} aria-label="Close">
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <p className="fw-medium mb-3" style={{ fontSize: 15 }}>{stem || "No stem entered yet."}</p>
            <div className="d-flex flex-column gap-2 mb-3">
              {options.filter((o) => o.option_text.trim()).map((o) => (
                <div
                  key={o.option_key}
                  className="p-2 rounded border d-flex justify-content-between"
                  style={{
                    borderColor: o.is_correct ? "var(--pt-success)" : "var(--pt-border)",
                    background: o.is_correct ? "var(--pt-success-bg)" : "var(--pt-surface)",
                    fontSize: 14,
                  }}
                >
                  <span><strong>{o.option_key}.</strong> {o.option_text}</span>
                  {o.is_correct && <span className="small fw-semibold" style={{ color: "var(--pt-success)" }}>Correct</span>}
                </div>
              ))}
            </div>
            {explanation && (
              <div className="p-3 rounded small" style={{ background: "var(--pt-surface-secondary)" }}>
                <strong>Explanation:</strong> {explanation}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
