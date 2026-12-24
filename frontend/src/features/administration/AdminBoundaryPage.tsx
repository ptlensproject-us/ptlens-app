import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Eye, Search, ShieldAlert, Users, X } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { useToast } from "../../app/ToastContext";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { adminService, candidatesService } from "../../services/endpoints";
import type { CandidateDetail, CandidateListItem, RoleRecord } from "../../types";

export function AdminBoundaryPage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole("ADMINISTRATOR");
  const { showToast } = useToast();

  const [candidates, setCandidates] = useState<CandidateListItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [verifiedFilter, setVerifiedFilter] = useState("");
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [selected, setSelected] = useState<CandidateDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadCandidates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await candidatesService.list({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        verified: verifiedFilter || undefined,
        page,
        page_size: 15,
      });
      setCandidates(res.results);
      setTotalCount(res.count);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, verifiedFilter, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadCandidates();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [loadCandidates]);

  useEffect(() => {
    if (!isAdmin) return;
    adminService.listRoles().then(setRoles).catch(() => undefined);
  }, [isAdmin]);

  async function openDetail(candidateId: string) {
    setDetailLoading(true);
    try {
      const detail = await candidatesService.get(candidateId);
      setSelected(detail);
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleSuspend(candidate: CandidateListItem) {
    const reason = window.prompt(`Enter suspension reason for ${candidate.email}:`);
    if (!reason || reason.trim().length < 3) return;
    try {
      await candidatesService.suspend(candidate.id, reason.trim());
      showToast(`${candidate.email} suspended.`, "success");
      await loadCandidates();
      if (selected?.id === candidate.id) {
        await openDetail(candidate.id);
      }
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  async function handleActivate(candidate: CandidateListItem) {
    try {
      await candidatesService.activate(candidate.id);
      showToast(`${candidate.email} reactivated.`, "success");
      await loadCandidates();
      if (selected?.id === candidate.id) {
        await openDetail(candidate.id);
      }
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / 15));

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div>
        <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>Candidate Management</h1>
        <p className="pt-caption mt-1 mb-0">
          Search, inspect consent history, manage account statuses, and review role permissions.
        </p>
      </div>

      {error && (
        <div role="alert" className="pt-error-summary">
          {error}
        </div>
      )}

      <div className="pt-card p-0 overflow-hidden">
        <div
          className="d-flex flex-wrap align-items-center justify-content-between gap-2"
          style={{ padding: "16px 20px", borderBottom: "1px solid var(--pt-border)" }}
        >
          <div style={{ position: "relative", flex: "1 1 220px", maxWidth: 320 }}>
            <Search
              size={14}
              style={{
                position: "absolute",
                left: 11,
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--pt-text-muted)",
              }}
              aria-hidden="true"
            />
            <input
              type="search"
              className="pt-input"
              style={{ minHeight: 36, padding: "6px 12px 6px 32px", fontSize: 13 }}
              placeholder="Search email, name, or cohort..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="d-flex flex-wrap gap-2">
            <select
              className="pt-select pt-select-sm"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by account status"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="inactive">Inactive</option>
            </select>

            <select
              className="pt-select pt-select-sm"
              value={verifiedFilter}
              onChange={(e) => {
                setVerifiedFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by email verification"
            >
              <option value="">All Verification</option>
              <option value="true">Verified</option>
              <option value="false">Pending</option>
            </select>
          </div>
        </div>

        <div className="table-responsive">
          <table className="pt-table">
            <thead>
              <tr>
                <th>Candidate</th>
                <th>Verification</th>
                <th>Status</th>
                <th>Consents</th>
                <th>Joined</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td><Skeleton width={170} /></td>
                    <td><Skeleton width={80} /></td>
                    <td><Skeleton width={70} /></td>
                    <td><Skeleton width={40} /></td>
                    <td><Skeleton width={90} /></td>
                    <td><Skeleton width={110} /></td>
                  </tr>
                ))
              ) : candidates.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <EmptyState
                      icon={<Users size={20} />}
                      title="No candidates found"
                      description="Try adjusting your search or filter criteria."
                    />
                  </td>
                </tr>
              ) : (
                candidates.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <div style={{ fontWeight: 500 }}>{c.display_name}</div>
                      <div className="pt-caption" style={{ color: "var(--pt-text-secondary)" }}>
                        {c.email}
                      </div>
                    </td>
                    <td>
                      <span className={`pt-pill ${c.is_email_verified ? "pt-pill-success" : "pt-pill-warning"}`}>
                        {c.is_email_verified ? "Verified" : "Pending"}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`pt-pill ${
                          c.is_suspended ? "pt-pill-danger" : c.is_active ? "pt-pill-success" : ""
                        }`}
                      >
                        {c.is_suspended ? "Suspended" : c.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="pt-tabular">{c.consent_count}</td>
                    <td className="pt-tabular" style={{ fontSize: 13, color: "var(--pt-text-secondary)", whiteSpace: "nowrap" }}>
                      {new Date(c.created_at).toLocaleDateString()}
                    </td>
                    <td>
                      <div className="d-flex align-items-center gap-1">
                        <button
                          type="button"
                          className="pt-btn pt-btn-secondary pt-btn-sm"
                          onClick={() => openDetail(c.id)}
                          disabled={detailLoading}
                        >
                          <Eye size={13} aria-hidden="true" />
                          <span>View</span>
                        </button>
                        {isAdmin && (
                          c.is_suspended ? (
                            <button
                              type="button"
                              className="pt-btn pt-btn-secondary pt-btn-sm"
                              onClick={() => handleActivate(c)}
                            >
                              <CheckCircle2 size={13} aria-hidden="true" />
                              <span>Activate</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="pt-btn pt-btn-ghost pt-btn-sm"
                              style={{ color: "var(--pt-danger)" }}
                              onClick={() => handleSuspend(c)}
                            >
                              <ShieldAlert size={13} aria-hidden="true" />
                              <span>Suspend</span>
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalCount > 15 && (
          <div
            className="d-flex align-items-center justify-content-between"
            style={{
              padding: "12px 20px",
              borderTop: "1px solid var(--pt-border)",
              fontSize: 13,
              color: "var(--pt-text-secondary)",
            }}
          >
            <span>
              Page {page} of {totalPages} ({totalCount} candidates)
            </span>
            <div className="d-flex gap-2">
              <button
                type="button"
                className="pt-btn pt-btn-secondary pt-btn-sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <button
                type="button"
                className="pt-btn pt-btn-secondary pt-btn-sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Candidate Detail Modal */}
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
          <div
            className="pt-card"
            style={{
              width: "100%",
              maxWidth: 680,
              maxHeight: "88vh",
              overflowY: "auto",
              padding: 24,
            }}
          >
            <div className="d-flex align-items-start justify-content-between mb-3">
              <div>
                <h2 className="pt-section-title">{selected.profile.display_name || selected.email}</h2>
                <div className="pt-caption">{selected.email}</div>
              </div>
              <button
                type="button"
                className="pt-icon-btn"
                style={{ width: 34, height: 34 }}
                onClick={() => setSelected(null)}
                aria-label="Close detail dialog"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="row g-3 mb-4">
              <div className="col-sm-6">
                <div className="pt-caption">Account Status</div>
                <div className="mt-1">
                  <span className={`pt-pill ${selected.is_suspended ? "pt-pill-danger" : "pt-pill-success"}`}>
                    {selected.is_suspended ? "Suspended" : "Active"}
                  </span>
                </div>
                {selected.suspension_reason && (
                  <div className="pt-caption mt-1" style={{ color: "var(--pt-danger-text)" }}>
                    Reason: {selected.suspension_reason}
                  </div>
                )}
              </div>
              <div className="col-sm-6">
                <div className="pt-caption">Target Exam / Cohort</div>
                <div style={{ fontSize: 14, fontWeight: 500, marginTop: 4 }}>
                  {selected.candidate_profile.target_exam_name || "—"}
                  {selected.candidate_profile.cohort_label ? ` (${selected.candidate_profile.cohort_label})` : ""}
                </div>
              </div>
            </div>

            <div className="mb-4">
              <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
                Consent History (Immutable)
              </h3>
              {selected.consents.length === 0 ? (
                <div className="pt-caption">No consent records found.</div>
              ) : (
                <div className="table-responsive">
                  <table className="pt-table" style={{ fontSize: 13 }}>
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th>Version</th>
                        <th>Accepted At (UTC)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selected.consents.map((c) => (
                        <tr key={c.id}>
                          <td>{c.consent_type}</td>
                          <td className="pt-mono">{c.version}</td>
                          <td className="pt-mono" style={{ fontSize: 12 }}>
                            {new Date(c.accepted_at).toISOString().replace("T", " ").slice(0, 19)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
                Account Audit History
              </h3>
              {selected.audit_history.length === 0 ? (
                <div className="pt-caption">No administrative audit entries for this account.</div>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {selected.audit_history.map((a) => (
                    <div
                      key={a.id}
                      style={{
                        padding: "10px 12px",
                        borderRadius: "var(--pt-radius-md)",
                        backgroundColor: "var(--pt-surface-secondary)",
                        border: "1px solid var(--pt-border)",
                        fontSize: 13,
                      }}
                    >
                      <div className="d-flex justify-content-between gap-2">
                        <span className="pt-mono" style={{ fontWeight: 600, fontSize: 12 }}>{a.action}</span>
                        <span className="pt-caption">{new Date(a.created_at).toISOString().slice(0, 19)}Z</span>
                      </div>
                      {a.reason && <div className="pt-caption mt-1">Reason: {a.reason}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {isAdmin && roles.length > 0 && (
        <div className="pt-card p-0 overflow-hidden">
          <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--pt-border)" }}>
            <span style={{ fontWeight: 600, fontSize: 15 }}>System Roles (Administrator Only)</span>
          </div>
          <div className="table-responsive">
            <table className="pt-table">
              <thead>
                <tr>
                  <th>Role</th>
                  <th>Code</th>
                  <th>Permissions</th>
                </tr>
              </thead>
              <tbody>
                {roles.map((role) => (
                  <tr key={role.id}>
                    <td style={{ fontWeight: 500 }}>{role.name}</td>
                    <td className="pt-mono" style={{ fontSize: 12 }}>{role.code}</td>
                    <td className="pt-tabular">{role.permissions.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
