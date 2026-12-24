import { useCallback, useEffect, useState } from "react";
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Mail,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  Send,
  Shield,
  Trash2,
  UserCheck,
  UserCog,
  Users,
  UserX,
  X,
} from "lucide-react";
import { useToast } from "../../app/ToastContext";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { staffService } from "../../services/endpoints";
import type {
  StaffMember,
  StaffRoleCode,
  StaffStatisticsResponse,
} from "../../types";

const STAFF_ROLE_OPTIONS: Array<{ value: StaffRoleCode; label: string; desc: string }> = [
  {
    value: "CONTENT_EDITOR",
    label: "Content Editor",
    desc: "Create, edit, tag, and import/export draft questions.",
  },
  {
    value: "REVIEWER",
    label: "Reviewer",
    desc: "Review, approve, or reject submitted question versions.",
  },
  {
    value: "SUPPORT",
    label: "Support",
    desc: "Assist candidates, inspect entitlements, and troubleshoot attempts.",
  },
];

function getRoleBadgeStyle(role: StaffRoleCode): React.CSSProperties {
  if (role === "CONTENT_EDITOR") {
    return { background: "var(--pt-primary-soft)", color: "var(--pt-primary-deep)" };
  }
  if (role === "REVIEWER") {
    return { background: "var(--pt-info-bg)", color: "var(--pt-info)" };
  }
  return { background: "var(--pt-warning-bg)", color: "var(--pt-warning)" };
}

function formatDate(iso: string | null): string {
  if (!iso) return "Never";
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

export function TeamManagementPage() {
  const { showToast } = useToast();

  const [stats, setStats] = useState<StaffStatisticsResponse | null>(null);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<StaffRoleCode | "">("");
  const [statusFilter, setStatusFilter] = useState<"active" | "inactive" | "">("");
  const [ordering, setOrdering] = useState<string>("-created_at");

  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals
  const [viewMember, setViewMember] = useState<StaffMember | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editMember, setEditMember] = useState<StaffMember | null>(null);
  const [deactivateMember, setDeactivateMember] = useState<StaffMember | null>(null);
  const [deactivateReason, setDeactivateReason] = useState("");
  const [deleteMember, setDeleteMember] = useState<StaffMember | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Create form state (role intentionally empty so admin must explicitly choose)
  const [createForm, setCreateForm] = useState<{
    first_name: string;
    last_name: string;
    email: string;
    role: StaffRoleCode | "";
    is_active: boolean;
    send_invitation: boolean;
    password: string;
    confirm_password: string;
  }>({
    first_name: "",
    last_name: "",
    email: "",
    role: "",
    is_active: true,
    send_invitation: true,
    password: "",
    confirm_password: "",
  });
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [showCreateConfirmPassword, setShowCreateConfirmPassword] = useState(false);
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
  const [resendingId, setResendingId] = useState<string | null>(null);

  // Edit form state
  const [editForm, setEditForm] = useState<{
    first_name: string;
    last_name: string;
    email: string;
    role: StaffRoleCode;
    is_active: boolean;
  }>({
    first_name: "",
    last_name: "",
    email: "",
    role: "CONTENT_EDITOR",
    is_active: true,
  });

  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      const data = await staffService.getStatistics();
      setStats(data);
    } catch {
      // Non-blocking: table error will surface if backend is down
    } finally {
      setStatsLoading(false);
    }
  }, []);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await staffService.list({
        search: search.trim() || undefined,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
        ordering,
        page,
        page_size: pageSize,
      });
      setStaffList(data.results);
      setTotalCount(data.count);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, statusFilter, ordering, page]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadStaff();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadStaff]);

  function toggleSort(field: "name" | "email" | "created_at" | "last_login") {
    setPage(1);
    setOrdering((prev) => (prev === field ? `-${field}` : field));
  }

  function openEdit(member: StaffMember) {
    setEditForm({
      first_name: member.first_name,
      last_name: member.last_name,
      email: member.email,
      role: member.role,
      is_active: member.status === "ACTIVE",
    });
    setEditMember(member);
  }

  async function handleRefresh() {
    await Promise.all([loadStats(), loadStaff()]);
  }

  function resetCreateModal() {
    setCreateOpen(false);
    setCreateForm({
      first_name: "",
      last_name: "",
      email: "",
      role: "",
      is_active: true,
      send_invitation: true,
      password: "",
      confirm_password: "",
    });
    setCreateErrors({});
    setShowCreatePassword(false);
    setShowCreateConfirmPassword(false);
  }

  function handleInvitationToggle(checked: boolean) {
    setCreateForm((f) => ({
      ...f,
      send_invitation: checked,
      password: checked ? "" : f.password,
      confirm_password: checked ? "" : f.confirm_password,
    }));
    if (checked) {
      setShowCreatePassword(false);
      setShowCreateConfirmPassword(false);
      setCreateErrors((prev) => {
        const next = { ...prev };
        delete next.password;
        delete next.confirm_password;
        return next;
      });
    }
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;

    const fieldErrors: Record<string, string> = {};
    if (!createForm.first_name.trim()) {
      fieldErrors.first_name = "First name is required.";
    }
    if (!createForm.email.trim()) {
      fieldErrors.email = "Email address is required.";
    }
    if (!createForm.role) {
      fieldErrors.role = "Please select a staff role.";
    }

    if (!createForm.send_invitation) {
      if (!createForm.password) {
        fieldErrors.password = "Password is required.";
      }
      if (!createForm.confirm_password) {
        fieldErrors.confirm_password = "Please confirm the password.";
      } else if (createForm.password && createForm.password !== createForm.confirm_password) {
        fieldErrors.confirm_password = "Passwords do not match.";
      }
    }

    if (Object.keys(fieldErrors).length > 0) {
      setCreateErrors(fieldErrors);
      return;
    }

    setCreateErrors({});
    setSubmitting(true);
    try {
      const payload: Parameters<typeof staffService.create>[0] = {
        first_name: createForm.first_name.trim(),
        last_name: createForm.last_name.trim(),
        email: createForm.email.trim(),
        role: createForm.role as StaffRoleCode,
        is_active: createForm.is_active,
        send_invitation: createForm.send_invitation,
      };
      if (!createForm.send_invitation) {
        payload.password = createForm.password;
        payload.confirm_password = createForm.confirm_password;
      }

      const created = await staffService.create(payload);
      if (created.invitation_status === "FAILED") {
        showToast(
          `Staff account created for ${created.email}, but the invitation email failed to send. Use Resend Invitation to retry.`,
          "error"
        );
      } else if (created.invitation_status === "SENT") {
        showToast(
          `Staff account created for ${created.email}. Single-use invitation email sent.`,
          "success"
        );
      } else if (created.invitation_status === "DEFERRED_INACTIVE") {
        showToast(
          `Inactive staff account created for ${created.email}. Reactivate and resend invitation when ready.`,
          "success"
        );
      } else {
        showToast(
          `Staff account created for ${created.email} with initial password.`,
          "success"
        );
      }
      resetCreateModal();
      await handleRefresh();
    } catch (err) {
      // Clear password fields on submission failure while preserving non-sensitive inputs
      setCreateForm((f) => ({ ...f, password: "", confirm_password: "" }));
      const message = extractApiErrorMessage(err);
      const apiDetails = (
        err as { response?: { data?: { error?: { details?: Record<string, string[] | string> } } } }
      )?.response?.data?.error?.details;
      if (apiDetails && typeof apiDetails === "object") {
        const mapped: Record<string, string> = {};
        for (const [k, v] of Object.entries(apiDetails)) {
          mapped[k] = Array.isArray(v) ? v.join(" ") : String(v);
        }
        setCreateErrors(mapped);
      }
      showToast(message, "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendInvitation(member: StaffMember) {
    setResendingId(member.id);
    try {
      const res = await staffService.resendInvitation(member.id);
      showToast(res.detail || `Invitation sent to ${member.email}.`, "success");
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setResendingId(null);
    }
  }

  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editMember) return;
    setSubmitting(true);
    try {
      await staffService.update(editMember.id, {
        first_name: editForm.first_name.trim(),
        last_name: editForm.last_name.trim(),
        email: editForm.email.trim(),
        role: editForm.role,
        is_active: editForm.is_active,
      });
      showToast(`Updated ${editForm.email}.`, "success");
      setEditMember(null);
      await handleRefresh();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeactivateConfirm() {
    if (!deactivateMember) return;
    setSubmitting(true);
    try {
      await staffService.deactivate(deactivateMember.id, deactivateReason.trim());
      showToast(`${deactivateMember.email} has been deactivated.`, "success");
      setDeactivateMember(null);
      setDeactivateReason("");
      await handleRefresh();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReactivate(member: StaffMember) {
    try {
      await staffService.reactivate(member.id);
      showToast(`${member.email} has been reactivated.`, "success");
      await handleRefresh();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteMember) return;
    setSubmitting(true);
    try {
      const res = await staffService.archive(deleteMember.id);
      showToast(res.detail || `${deleteMember.email} archived.`, "success");
      setDeleteMember(null);
      await handleRefresh();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      {/* Header row */}
      <div className="d-flex flex-wrap align-items-start justify-content-between gap-3">
        <div>
          <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>
            Team & Role Management
          </h1>
          <p className="pt-caption mt-1 mb-0">
            Manage platform staff, assign responsibilities and control access permissions.
          </p>
        </div>

        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="btn btn-outline-secondary d-inline-flex align-items-center gap-2"
            style={{ borderRadius: "var(--pt-radius-sm)", fontSize: 13.5 }}
            onClick={handleRefresh}
          >
            <RefreshCw size={15} aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            className="btn btn-primary d-inline-flex align-items-center gap-2"
            style={{
              background: "var(--pt-primary)",
              borderColor: "var(--pt-primary)",
              borderRadius: "var(--pt-radius-sm)",
              fontSize: 13.5,
              fontWeight: 500,
            }}
            onClick={() => setCreateOpen(true)}
          >
            <Plus size={16} aria-hidden="true" />
            Create Staff Account
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="row g-3">
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="pt-card h-100 d-flex align-items-center gap-3">
            <div
              className="d-flex align-items-center justify-content-center"
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: "var(--pt-primary-soft)",
                color: "var(--pt-primary)",
                flexShrink: 0,
              }}
            >
              <Users size={20} aria-hidden="true" />
            </div>
            <div>
              <div className="pt-caption">Total Staff Members</div>
              <div style={{ fontSize: 26, fontWeight: 700, color: "var(--pt-text-primary)", lineHeight: 1.2 }}>
                {statsLoading ? <Skeleton width={40} height={24} /> : (stats?.total_staff ?? 0)}
              </div>
            </div>
          </div>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <div className="pt-card h-100 d-flex align-items-center gap-3">
            <div
              className="d-flex align-items-center justify-content-center"
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: "var(--pt-success-bg)",
                color: "var(--pt-success)",
                flexShrink: 0,
              }}
            >
              <UserCheck size={20} aria-hidden="true" />
            </div>
            <div>
              <div className="pt-caption">Active Staff</div>
              <div style={{ fontSize: 26, fontWeight: 700, color: "var(--pt-text-primary)", lineHeight: 1.2 }}>
                {statsLoading ? <Skeleton width={40} height={24} /> : (stats?.active_staff ?? 0)}
              </div>
            </div>
          </div>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <div className="pt-card h-100 d-flex align-items-center gap-3">
            <div
              className="d-flex align-items-center justify-content-center"
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: "var(--pt-danger-bg)",
                color: "var(--pt-danger)",
                flexShrink: 0,
              }}
            >
              <UserX size={20} aria-hidden="true" />
            </div>
            <div>
              <div className="pt-caption">Inactive Staff</div>
              <div style={{ fontSize: 26, fontWeight: 700, color: "var(--pt-text-primary)", lineHeight: 1.2 }}>
                {statsLoading ? <Skeleton width={40} height={24} /> : (stats?.inactive_staff ?? 0)}
              </div>
            </div>
          </div>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <div className="pt-card h-100 d-flex flex-column justify-content-center" style={{ gap: 6 }}>
            <div className="d-flex align-items-center gap-2 pt-caption">
              <Shield size={14} style={{ color: "var(--pt-primary)" }} aria-hidden="true" />
              Role Distribution
            </div>
            {statsLoading ? (
              <Skeleton width="100%" height={20} />
            ) : (
              <div className="d-flex flex-wrap gap-2">
                {(stats?.role_distribution ?? []).map((item) => (
                  <span
                    key={item.role}
                    style={{
                      ...getRoleBadgeStyle(item.role),
                      padding: "2px 8px",
                      borderRadius: 999,
                      fontSize: 11.5,
                      fontWeight: 600,
                    }}
                  >
                    {item.name.split(" ")[0]}: {item.count}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="pt-error-summary">
          {error}
        </div>
      )}

      {/* Staff Directory Table */}
      <div className="pt-card p-0 overflow-hidden">
        <div
          className="d-flex flex-wrap align-items-center justify-content-between gap-2"
          style={{ padding: "14px 18px", borderBottom: "1px solid var(--pt-border)" }}
        >
          <div className="position-relative" style={{ minWidth: 240, maxWidth: 340, flex: 1 }}>
            <Search
              size={15}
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
              type="text"
              className="form-control form-control-sm"
              style={{ paddingLeft: 32, borderRadius: "var(--pt-radius-sm)" }}
              placeholder="Search by name or email..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            <select
              className="form-select form-select-sm"
              style={{ width: "auto", borderRadius: "var(--pt-radius-sm)" }}
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value as StaffRoleCode | "");
                setPage(1);
              }}
            >
              <option value="">All Staff Roles</option>
              <option value="CONTENT_EDITOR">Content Editor</option>
              <option value="REVIEWER">Reviewer</option>
              <option value="SUPPORT">Support</option>
            </select>

            <select
              className="form-select form-select-sm"
              style={{ width: "auto", borderRadius: "var(--pt-radius-sm)" }}
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "active" | "inactive" | "");
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        <div className="table-responsive">
          <table className="table mb-0 align-middle">
            <thead>
              <tr style={{ background: "var(--pt-surface-secondary)" }}>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)", padding: "12px 18px" }}>
                  Staff ID
                </th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>
                  <button
                    type="button"
                    className="btn btn-link p-0 text-decoration-none d-inline-flex align-items-center gap-1"
                    style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}
                    onClick={() => toggleSort("name")}
                  >
                    Full Name <ArrowUpDown size={12} aria-hidden="true" />
                  </button>
                </th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>
                  <button
                    type="button"
                    className="btn btn-link p-0 text-decoration-none d-inline-flex align-items-center gap-1"
                    style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}
                    onClick={() => toggleSort("email")}
                  >
                    Email <ArrowUpDown size={12} aria-hidden="true" />
                  </button>
                </th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>
                  Role
                </th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>
                  Status
                </th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>
                  <button
                    type="button"
                    className="btn btn-link p-0 text-decoration-none d-inline-flex align-items-center gap-1"
                    style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}
                    onClick={() => toggleSort("created_at")}
                  >
                    Created At <ArrowUpDown size={12} aria-hidden="true" />
                  </button>
                </th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>
                  <button
                    type="button"
                    className="btn btn-link p-0 text-decoration-none d-inline-flex align-items-center gap-1"
                    style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}
                    onClick={() => toggleSort("last_login")}
                  >
                    Last Login <ArrowUpDown size={12} aria-hidden="true" />
                  </button>
                </th>
                <th
                  className="text-end"
                  style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)", paddingRight: 18 }}
                >
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={8} style={{ padding: "14px 18px" }}>
                      <Skeleton width="100%" height={20} />
                    </td>
                  </tr>
                ))
              ) : staffList.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: 28 }}>
                    <EmptyState
                      icon={<UserCog size={24} aria-hidden="true" />}
                      title="No staff members found"
                      description="Create a Content Editor, Reviewer, or Support account or adjust your filters."
                    />
                  </td>
                </tr>
              ) : (
                staffList.map((member) => (
                  <tr key={member.id} style={{ borderColor: "var(--pt-border)" }}>
                    <td style={{ padding: "13px 18px", fontFamily: "monospace", fontSize: 12.5, color: "var(--pt-text-secondary)" }}>
                      {member.staff_id}
                    </td>
                    <td style={{ fontSize: 14, fontWeight: 500, color: "var(--pt-text-primary)" }}>
                      {member.full_name}
                    </td>
                    <td style={{ fontSize: 13.5, color: "var(--pt-text-secondary)" }}>
                      {member.email}
                    </td>
                    <td>
                      <span
                        style={{
                          ...getRoleBadgeStyle(member.role),
                          padding: "3px 10px",
                          borderRadius: 999,
                          fontSize: 12,
                          fontWeight: 600,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {member.role_name}
                      </span>
                    </td>
                    <td>
                      <div className="d-flex flex-column align-items-start gap-1">
                        <span
                          style={{
                            background: member.status === "ACTIVE" ? "var(--pt-success-bg)" : "var(--pt-danger-bg)",
                            color: member.status === "ACTIVE" ? "var(--pt-success)" : "var(--pt-danger)",
                            padding: "3px 10px",
                            borderRadius: 999,
                            fontSize: 12,
                            fontWeight: 600,
                          }}
                        >
                          {member.status === "ACTIVE" ? "Active" : "Inactive"}
                        </span>
                        {member.password_setup_pending && member.status === "ACTIVE" && (
                          <span style={{ fontSize: 11, color: "var(--pt-text-muted)" }}>
                            Setup pending
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)", whiteSpace: "nowrap" }}>
                      {formatDate(member.created_at)}
                    </td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)", whiteSpace: "nowrap" }}>
                      {formatDate(member.last_login)}
                    </td>
                    <td className="text-end" style={{ paddingRight: 18, whiteSpace: "nowrap" }}>
                      <div className="d-inline-flex align-items-center gap-1">
                        <button
                          type="button"
                          className="pt-icon-btn"
                          style={{ width: 32, height: 32 }}
                          title="View details"
                          aria-label={`View ${member.full_name}`}
                          onClick={() => setViewMember(member)}
                        >
                          <Eye size={15} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="pt-icon-btn"
                          style={{ width: 32, height: 32 }}
                          title="Edit staff account"
                          aria-label={`Edit ${member.full_name}`}
                          onClick={() => openEdit(member)}
                        >
                          <Pencil size={15} aria-hidden="true" />
                        </button>
                        {member.password_setup_pending && member.status === "ACTIVE" && (
                          <button
                            type="button"
                            className="pt-icon-btn"
                            style={{ width: 32, height: 32, color: "var(--pt-primary)" }}
                            title="Resend password setup invitation"
                            aria-label={`Resend invitation to ${member.full_name}`}
                            disabled={resendingId === member.id}
                            onClick={() => handleResendInvitation(member)}
                          >
                            <Send size={14} aria-hidden="true" />
                          </button>
                        )}
                        {member.status === "ACTIVE" ? (
                          <button
                            type="button"
                            className="pt-icon-btn"
                            style={{ width: 32, height: 32, color: "var(--pt-warning)" }}
                            title="Deactivate account"
                            aria-label={`Deactivate ${member.full_name}`}
                            onClick={() => {
                              setDeactivateMember(member);
                              setDeactivateReason("");
                            }}
                          >
                            <Power size={15} aria-hidden="true" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="pt-icon-btn"
                            style={{ width: 32, height: 32, color: "var(--pt-success)" }}
                            title="Reactivate account"
                            aria-label={`Reactivate ${member.full_name}`}
                            onClick={() => handleReactivate(member)}
                          >
                            <Power size={15} aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          className="pt-icon-btn"
                          style={{ width: 32, height: 32, color: "var(--pt-danger)" }}
                          title="Archive / delete staff account"
                          aria-label={`Archive ${member.full_name}`}
                          onClick={() => setDeleteMember(member)}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div
          className="d-flex flex-wrap align-items-center justify-content-between gap-2"
          style={{ padding: "12px 18px", borderTop: "1px solid var(--pt-border)" }}
        >
          <span className="pt-caption">
            Showing {staffList.length} of {totalCount} staff account{totalCount === 1 ? "" : "s"}
          </span>
          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={14} aria-hidden="true" /> Prev
            </button>
            <span className="pt-caption" style={{ minWidth: 72, textAlign: "center" }}>
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* View Detail Modal */}
      {viewMember && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ background: "rgba(23, 21, 43, 0.4)", zIndex: 1050 }}
          role="dialog"
          aria-modal="true"
          aria-label="Staff member details"
        >
          <div className="pt-card w-100" style={{ maxWidth: 480 }}>
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="pt-section-title mb-0" style={{ fontSize: 18 }}>Staff Account Details</h2>
              <button type="button" className="pt-icon-btn" style={{ width: 32, height: 32 }} onClick={() => setViewMember(null)} aria-label="Close">
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <dl className="row mb-0" style={{ fontSize: 13.5, rowGap: 10 }}>
              <dt className="col-4 text-muted">Staff ID</dt>
              <dd className="col-8 mb-0 font-monospace">{viewMember.staff_id}</dd>
              <dt className="col-4 text-muted">Full Name</dt>
              <dd className="col-8 mb-0 fw-medium">{viewMember.full_name}</dd>
              <dt className="col-4 text-muted">Email</dt>
              <dd className="col-8 mb-0">{viewMember.email}</dd>
              <dt className="col-4 text-muted">Role</dt>
              <dd className="col-8 mb-0">
                <span style={{ ...getRoleBadgeStyle(viewMember.role), padding: "2px 9px", borderRadius: 999, fontSize: 12, fontWeight: 600 }}>
                  {viewMember.role_name}
                </span>
              </dd>
              <dt className="col-4 text-muted">Status</dt>
              <dd className="col-8 mb-0">{viewMember.status === "ACTIVE" ? "Active" : "Inactive"}</dd>
              {viewMember.suspension_reason && (
                <>
                  <dt className="col-4 text-muted">Reason</dt>
                  <dd className="col-8 mb-0">{viewMember.suspension_reason}</dd>
                </>
              )}
              <dt className="col-4 text-muted">Created</dt>
              <dd className="col-8 mb-0">{formatDate(viewMember.created_at)}</dd>
              <dt className="col-4 text-muted">Last Login</dt>
              <dd className="col-8 mb-0">{formatDate(viewMember.last_login)}</dd>
            </dl>
            <div className="d-flex justify-content-end mt-4">
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setViewMember(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Staff Modal */}
      {createOpen && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ background: "rgba(23, 21, 43, 0.4)", zIndex: 1050 }}
          role="dialog"
          aria-modal="true"
          aria-label="Create staff account"
        >
          <div className="pt-card w-100" style={{ maxWidth: 520 }}>
            <div className="d-flex align-items-center justify-content-between mb-3">
              <div>
                <h2 className="pt-section-title mb-0" style={{ fontSize: 18 }}>Create Staff Account</h2>
                <p className="pt-caption mb-0 mt-1">
                  Assign Content Editor, Reviewer, or Support access. Administrator accounts cannot be created here.
                </p>
              </div>
              <button type="button" className="pt-icon-btn" style={{ width: 32, height: 32 }} onClick={resetCreateModal} aria-label="Close">
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} noValidate className="d-flex flex-column" style={{ gap: 14 }}>
              <div className="row g-2">
                <div className="col-sm-6">
                  <label className="form-label small fw-medium mb-1" htmlFor="create-first-name">First Name *</label>
                  <input
                    id="create-first-name"
                    type="text"
                    required
                    className={`form-control form-control-sm ${createErrors.first_name ? "is-invalid" : ""}`}
                    value={createForm.first_name}
                    onChange={(e) => {
                      setCreateForm((f) => ({ ...f, first_name: e.target.value }));
                      if (createErrors.first_name) setCreateErrors((p) => ({ ...p, first_name: "" }));
                    }}
                  />
                  {createErrors.first_name && (
                    <div className="invalid-feedback d-block">{createErrors.first_name}</div>
                  )}
                </div>
                <div className="col-sm-6">
                  <label className="form-label small fw-medium mb-1" htmlFor="create-last-name">Last Name</label>
                  <input
                    id="create-last-name"
                    type="text"
                    className="form-control form-control-sm"
                    value={createForm.last_name}
                    onChange={(e) => setCreateForm((f) => ({ ...f, last_name: e.target.value }))}
                  />
                </div>
              </div>

              <div>
                <label className="form-label small fw-medium mb-1" htmlFor="create-email">Email Address *</label>
                <input
                  id="create-email"
                  type="email"
                  required
                  className={`form-control form-control-sm ${createErrors.email ? "is-invalid" : ""}`}
                  placeholder="staff@example.com"
                  value={createForm.email}
                  onChange={(e) => {
                    setCreateForm((f) => ({ ...f, email: e.target.value }));
                    if (createErrors.email) setCreateErrors((p) => ({ ...p, email: "" }));
                  }}
                />
                {createErrors.email && (
                  <div className="invalid-feedback d-block">{createErrors.email}</div>
                )}
              </div>

              <div>
                <label className="form-label small fw-medium mb-1" htmlFor="create-role">Role Assignment *</label>
                <select
                  id="create-role"
                  required
                  className={`form-select form-select-sm ${createErrors.role ? "is-invalid" : ""}`}
                  value={createForm.role}
                  onChange={(e) => {
                    setCreateForm((f) => ({ ...f, role: e.target.value as StaffRoleCode | "" }));
                    if (createErrors.role) setCreateErrors((p) => ({ ...p, role: "" }));
                  }}
                >
                  <option value="">Select a role...</option>
                  {STAFF_ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                {createErrors.role ? (
                  <div className="invalid-feedback d-block">{createErrors.role}</div>
                ) : (
                  <div className="pt-caption mt-1">
                    {createForm.role
                      ? STAFF_ROLE_OPTIONS.find((o) => o.value === createForm.role)?.desc
                      : "Choose Content Editor, Reviewer, or Support explicitly."}
                  </div>
                )}
              </div>

              {!createForm.send_invitation && (
                <div
                  className="d-flex flex-column pt-fade-in"
                  style={{
                    gap: 12,
                    padding: 12,
                    borderRadius: "var(--pt-radius-sm)",
                    background: "var(--pt-surface-secondary)",
                    border: "1px solid var(--pt-border)",
                    transition: "opacity 180ms ease",
                  }}
                >
                  <div>
                    <label className="form-label small fw-medium mb-1" htmlFor="create-password">
                      Password *
                    </label>
                    <div className="position-relative">
                      <input
                        id="create-password"
                        type={showCreatePassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Enter initial password"
                        className={`form-control form-control-sm ${createErrors.password ? "is-invalid" : ""}`}
                        style={{ paddingRight: 36 }}
                        value={createForm.password}
                        onChange={(e) => {
                          setCreateForm((f) => ({ ...f, password: e.target.value }));
                          if (createErrors.password) setCreateErrors((p) => ({ ...p, password: "" }));
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn-link p-0 position-absolute top-50 end-0 translate-middle-y me-2"
                        style={{ color: "var(--pt-text-muted)" }}
                        onClick={() => setShowCreatePassword((v) => !v)}
                        aria-label={showCreatePassword ? "Hide password" : "Show password"}
                      >
                        {showCreatePassword ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                      </button>
                    </div>
                    {createErrors.password ? (
                      <div className="invalid-feedback d-block">{createErrors.password}</div>
                    ) : (
                      <div className="pt-caption mt-1" style={{ fontSize: 11.5 }}>
                        Minimum 10 characters; avoid common passwords.
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="form-label small fw-medium mb-1" htmlFor="create-confirm-password">
                      Confirm Password *
                    </label>
                    <div className="position-relative">
                      <input
                        id="create-confirm-password"
                        type={showCreateConfirmPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Re-enter password"
                        className={`form-control form-control-sm ${createErrors.confirm_password ? "is-invalid" : ""}`}
                        style={{ paddingRight: 36 }}
                        value={createForm.confirm_password}
                        onChange={(e) => {
                          setCreateForm((f) => ({ ...f, confirm_password: e.target.value }));
                          if (createErrors.confirm_password) {
                            setCreateErrors((p) => ({ ...p, confirm_password: "" }));
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn-link p-0 position-absolute top-50 end-0 translate-middle-y me-2"
                        style={{ color: "var(--pt-text-muted)" }}
                        onClick={() => setShowCreateConfirmPassword((v) => !v)}
                        aria-label={showCreateConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                      >
                        {showCreateConfirmPassword ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                      </button>
                    </div>
                    {createErrors.confirm_password && (
                      <div className="invalid-feedback d-block">{createErrors.confirm_password}</div>
                    )}
                  </div>
                </div>
              )}

              <div className="d-flex flex-column gap-2 pt-1">
                <div className="form-check">
                  <input
                    id="create-active"
                    type="checkbox"
                    className="form-check-input"
                    checked={createForm.is_active}
                    onChange={(e) => setCreateForm((f) => ({ ...f, is_active: e.target.checked }))}
                  />
                  <label className="form-check-label small" htmlFor="create-active">
                    Activate account immediately
                  </label>
                </div>
                <div className="form-check">
                  <input
                    id="create-invite"
                    type="checkbox"
                    className="form-check-input"
                    checked={createForm.send_invitation}
                    onChange={(e) => handleInvitationToggle(e.target.checked)}
                  />
                  <label className="form-check-label small d-inline-flex align-items-center gap-1" htmlFor="create-invite">
                    <Mail size={13} aria-hidden="true" />
                    Send single-use password setup invitation email
                  </label>
                </div>
              </div>

              <div className="d-flex justify-content-end gap-2 mt-2">
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={resetCreateModal}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  style={{ background: "var(--pt-primary)", borderColor: "var(--pt-primary)" }}
                  disabled={submitting}
                >
                  {submitting ? "Creating..." : "Create Staff Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Staff Modal */}
      {editMember && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ background: "rgba(23, 21, 43, 0.4)", zIndex: 1050 }}
          role="dialog"
          aria-modal="true"
          aria-label="Edit staff account"
        >
          <div className="pt-card w-100" style={{ maxWidth: 500 }}>
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="pt-section-title mb-0" style={{ fontSize: 18 }}>Edit Staff Account</h2>
              <button type="button" className="pt-icon-btn" style={{ width: 32, height: 32 }} onClick={() => setEditMember(null)} aria-label="Close">
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="d-flex flex-column" style={{ gap: 14 }}>
              <div className="row g-2">
                <div className="col-sm-6">
                  <label className="form-label small fw-medium mb-1" htmlFor="edit-first-name">First Name *</label>
                  <input
                    id="edit-first-name"
                    type="text"
                    required
                    className="form-control form-control-sm"
                    value={editForm.first_name}
                    onChange={(e) => setEditForm((f) => ({ ...f, first_name: e.target.value }))}
                  />
                </div>
                <div className="col-sm-6">
                  <label className="form-label small fw-medium mb-1" htmlFor="edit-last-name">Last Name</label>
                  <input
                    id="edit-last-name"
                    type="text"
                    className="form-control form-control-sm"
                    value={editForm.last_name}
                    onChange={(e) => setEditForm((f) => ({ ...f, last_name: e.target.value }))}
                  />
                </div>
              </div>
              <div>
                <label className="form-label small fw-medium mb-1" htmlFor="edit-email">Email Address *</label>
                <input
                  id="edit-email"
                  type="email"
                  required
                  className="form-control form-control-sm"
                  value={editForm.email}
                  onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                />
              </div>
              <div>
                <label className="form-label small fw-medium mb-1" htmlFor="edit-role">Assigned Role *</label>
                <select
                  id="edit-role"
                  className="form-select form-select-sm"
                  value={editForm.role}
                  onChange={(e) => setEditForm((f) => ({ ...f, role: e.target.value as StaffRoleCode }))}
                >
                  {STAFF_ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                <div className="pt-caption mt-1">
                  Changing a staff role revokes active refresh tokens and logs the change to the audit trail.
                </div>
              </div>
              <div className="form-check">
                <input
                  id="edit-active"
                  type="checkbox"
                  className="form-check-input"
                  checked={editForm.is_active}
                  onChange={(e) => setEditForm((f) => ({ ...f, is_active: e.target.checked }))}
                />
                <label className="form-check-label small" htmlFor="edit-active">
                  Account Active
                </label>
              </div>
              <div className="d-flex justify-content-end gap-2 mt-2">
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setEditMember(null)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  style={{ background: "var(--pt-primary)", borderColor: "var(--pt-primary)" }}
                  disabled={submitting}
                >
                  {submitting ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Deactivate Confirmation Modal */}
      {deactivateMember && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ background: "rgba(23, 21, 43, 0.4)", zIndex: 1050 }}
          role="dialog"
          aria-modal="true"
          aria-label="Deactivate staff account"
        >
          <div className="pt-card w-100" style={{ maxWidth: 460 }}>
            <h2 className="pt-section-title mb-2" style={{ fontSize: 18 }}>Deactivate Staff Account</h2>
            <p className="pt-caption mb-3">
              <strong>{deactivateMember.full_name}</strong> ({deactivateMember.email}) will immediately lose access and all active refresh tokens will be revoked.
            </p>
            <label className="form-label small fw-medium mb-1" htmlFor="deactivate-reason">
              Reason (optional)
            </label>
            <textarea
              id="deactivate-reason"
              rows={2}
              className="form-control form-control-sm mb-3"
              placeholder="e.g., Role concluded, temporary leave..."
              value={deactivateReason}
              onChange={(e) => setDeactivateReason(e.target.value)}
            />
            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setDeactivateMember(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{ background: "var(--pt-warning)", color: "#fff" }}
                disabled={submitting}
                onClick={handleDeactivateConfirm}
              >
                {submitting ? "Deactivating..." : "Deactivate Account"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Safe Archive / Delete Confirmation Modal */}
      {deleteMember && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ background: "rgba(23, 21, 43, 0.4)", zIndex: 1050 }}
          role="dialog"
          aria-modal="true"
          aria-label="Archive staff account"
        >
          <div className="pt-card w-100" style={{ maxWidth: 480 }}>
            <h2 className="pt-section-title mb-2" style={{ fontSize: 18 }}>Archive & Remove Staff Access</h2>
            <p className="small mb-2">
              You are about to remove access for <strong>{deleteMember.full_name}</strong> ({deleteMember.email}) — <strong>{deleteMember.role_name}</strong>.
            </p>
            <div
              className="p-3 mb-3 rounded"
              style={{
                background: "var(--pt-danger-bg)",
                color: "var(--pt-danger)",
                fontSize: 12.5,
              }}
            >
              For compliance and audit integrity, this safely archives and deactivates the account while preserving all historical questions, review records, and audit logs. Active sessions are revoked immediately.
            </div>
            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setDeleteMember(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{ background: "var(--pt-danger)", color: "#fff" }}
                disabled={submitting}
                onClick={handleDeleteConfirm}
              >
                {submitting ? "Archiving..." : "Confirm Archive"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
