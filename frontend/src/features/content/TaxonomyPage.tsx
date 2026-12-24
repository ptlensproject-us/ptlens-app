import { useCallback, useEffect, useState } from "react";
import { Download, Plus } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { useToast } from "../../app/ToastContext";
import { extractApiErrorMessage } from "../../services/api";
import { questionsService, taxonomyService } from "../../services/endpoints";
import type { TagDimension } from "../../types";

export function TaxonomyPage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole("ADMINISTRATOR");
  const { showToast } = useToast();

  const [dimensions, setDimensions] = useState<TagDimension[]>([]);
  const [loading, setLoading] = useState(true);
  const [newDimName, setNewDimName] = useState("");
  const [newDimCode, setNewDimCode] = useState("");
  const [newDimMode, setNewDimMode] = useState<"SINGLE" | "MULTIPLE">("MULTIPLE");
  const [newDimRequired, setNewDimRequired] = useState(false);

  const [valueDimId, setValueDimId] = useState("");
  const [valueLabel, setValueLabel] = useState("");
  const [valueCode, setValueCode] = useState("");
  const [parentId, setParentId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const dims = await taxonomyService.listDimensions();
      setDimensions(dims);
      if (dims.length > 0 && !valueDimId) setValueDimId(dims[0].id);
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [showToast, valueDimId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreateDimension(e: React.FormEvent) {
    e.preventDefault();
    try {
      await taxonomyService.createDimension({
        name: newDimName.trim(),
        code: newDimCode.trim().toLowerCase().replace(/\s+/g, "-"),
        selection_mode: newDimMode,
        is_required_for_publish: newDimRequired,
      });
      setNewDimName("");
      setNewDimCode("");
      showToast("Tag dimension created.", "success");
      await load();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  async function handleCreateValue(e: React.FormEvent) {
    e.preventDefault();
    try {
      await taxonomyService.createValue({
        dimension: valueDimId,
        label: valueLabel.trim(),
        code: valueCode.trim().toLowerCase().replace(/\s+/g, "-"),
        parent: parentId || null,
      });
      setValueLabel("");
      setValueCode("");
      setParentId("");
      showToast("Tag value added.", "success");
      await load();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  async function handleToggle(dim: TagDimension) {
    try {
      await taxonomyService.toggleDimension(dim.id, !dim.is_active);
      showToast(`${dim.name} ${dim.is_active ? "deactivated" : "activated"}.`, "success");
      await load();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  const selectedDimValues = dimensions.find((d) => d.id === valueDimId)?.values || [];

  return (
    <div>
      <div className="d-flex flex-wrap align-items-end justify-content-between gap-2 mb-4">
        <div>
          <h1 style={{ fontSize: 28, marginBottom: 6 }}>Tag taxonomy</h1>
          <p style={{ fontSize: 15, color: "var(--pt-text-secondary)", marginBottom: 0 }}>
            Configurable multidimensional tagging with parent-child hierarchies.
          </p>
        </div>
        <button
          type="button"
          className="pt-btn pt-btn-secondary pt-btn-sm"
          onClick={() => questionsService.downloadCsv("/taxonomy/values/export/", "ptlens_taxonomy.csv")}
        >
          <Download size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>Export CSV</span>
        </button>
      </div>

      {isAdmin && (
        <div className="row g-3 mb-4">
          <div className="col-lg-6">
            <div className="pt-card h-100">
              <h2 style={{ fontSize: 16, marginBottom: 14 }}>Create dimension</h2>
              <form onSubmit={handleCreateDimension} className="row g-2">
                <div className="col-sm-6">
                  <label htmlFor="dim-name" className="pt-label">Name</label>
                  <input
                    id="dim-name"
                    className="pt-input"
                    value={newDimName}
                    onChange={(e) => {
                      setNewDimName(e.target.value);
                      setNewDimCode(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
                    }}
                    required
                  />
                </div>
                <div className="col-sm-6">
                  <label htmlFor="dim-code" className="pt-label">Code</label>
                  <input
                    id="dim-code"
                    className="pt-input pt-mono"
                    value={newDimCode}
                    onChange={(e) => setNewDimCode(e.target.value)}
                    required
                  />
                </div>
                <div className="col-sm-6">
                  <label htmlFor="dim-mode" className="pt-label">Selection mode</label>
                  <select
                    id="dim-mode"
                    className="pt-input"
                    value={newDimMode}
                    onChange={(e) => setNewDimMode(e.target.value as "SINGLE" | "MULTIPLE")}
                  >
                    <option value="SINGLE">Single value</option>
                    <option value="MULTIPLE">Multiple values</option>
                  </select>
                </div>
                <div className="col-sm-6 d-flex align-items-end">
                  <div className="form-check mb-2">
                    <input
                      id="dim-req"
                      type="checkbox"
                      className="form-check-input"
                      checked={newDimRequired}
                      onChange={(e) => setNewDimRequired(e.target.checked)}
                    />
                    <label htmlFor="dim-req" className="form-check-label" style={{ fontSize: 13 }}>
                      Required for publish
                    </label>
                  </div>
                </div>
                <div className="col-12 mt-2">
                  <button type="submit" className="pt-btn pt-btn-primary pt-btn-sm">
                    <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>Add dimension</span>
                  </button>
                </div>
              </form>
            </div>
          </div>

          <div className="col-lg-6">
            <div className="pt-card h-100">
              <h2 style={{ fontSize: 16, marginBottom: 14 }}>Add tag value</h2>
              <form onSubmit={handleCreateValue} className="row g-2">
                <div className="col-sm-6">
                  <label htmlFor="val-dim" className="pt-label">Dimension</label>
                  <select
                    id="val-dim"
                    className="pt-input"
                    value={valueDimId}
                    onChange={(e) => setValueDimId(e.target.value)}
                    required
                  >
                    {dimensions.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div className="col-sm-6">
                  <label htmlFor="val-parent" className="pt-label">Parent (optional)</label>
                  <select
                    id="val-parent"
                    className="pt-input"
                    value={parentId}
                    onChange={(e) => setParentId(e.target.value)}
                  >
                    <option value="">None (top-level)</option>
                    {selectedDimValues.map((v) => (
                      <option key={v.id} value={v.id}>{v.label}</option>
                    ))}
                  </select>
                </div>
                <div className="col-sm-6">
                  <label htmlFor="val-label" className="pt-label">Label</label>
                  <input
                    id="val-label"
                    className="pt-input"
                    value={valueLabel}
                    onChange={(e) => {
                      setValueLabel(e.target.value);
                      setValueCode(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
                    }}
                    required
                  />
                </div>
                <div className="col-sm-6">
                  <label htmlFor="val-code" className="pt-label">Code</label>
                  <input
                    id="val-code"
                    className="pt-input pt-mono"
                    value={valueCode}
                    onChange={(e) => setValueCode(e.target.value)}
                    required
                  />
                </div>
                <div className="col-12 mt-2">
                  <button type="submit" className="pt-btn pt-btn-secondary pt-btn-sm">
                    <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>Add value</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="pt-card text-center py-4" style={{ color: "var(--pt-text-muted)" }}>
          Loading taxonomy...
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {dimensions.map((dim) => (
            <div key={dim.id} className="pt-card">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <div>
                  <div className="d-flex align-items-center gap-2">
                    <h3 style={{ fontSize: 16, marginBottom: 0 }}>{dim.name}</h3>
                    <span className="pt-mono" style={{ fontSize: 12, color: "var(--pt-text-muted)" }}>
                      {dim.code}
                    </span>
                    <span className="pt-pill">{dim.selection_mode}</span>
                    {dim.is_required_for_publish && (
                      <span className="pt-pill pt-pill-warning">Required</span>
                    )}
                    {!dim.is_active && <span className="pt-pill">Inactive</span>}
                  </div>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    className="pt-btn pt-btn-ghost pt-btn-sm"
                    onClick={() => handleToggle(dim)}
                  >
                    {dim.is_active ? "Deactivate" : "Activate"}
                  </button>
                )}
              </div>

              <div className="d-flex flex-wrap gap-2">
                {dim.values.length === 0 ? (
                  <span style={{ fontSize: 13, color: "var(--pt-text-muted)" }}>No values yet.</span>
                ) : (
                  dim.values.map((val) => (
                    <span key={val.id} className="pt-pill pt-pill-accent">
                      {val.parent_label ? `${val.parent_label} / ${val.label}` : val.label}
                    </span>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
