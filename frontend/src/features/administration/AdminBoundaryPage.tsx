import { useEffect, useState } from "react";
import { useAuth } from "../../app/AuthContext";
import { adminService } from "../../services/endpoints";
import { extractApiErrorMessage } from "../../services/api";
import type { AdminUserSummary, RoleRecord } from "../../types";

export function AdminBoundaryPage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole("ADMINISTRATOR");

  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const userList = await adminService.listUsers();
        if (!active) return;
        setUsers(userList);

        if (isAdmin) {
          const roleList = await adminService.listRoles();
          if (active) setRoles(roleList);
        }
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
  }, [isAdmin]);

  return (
    <div>
      <div className="mb-4">
        <h1 style={{ fontSize: 28, marginBottom: 6 }}>Administration</h1>
        <p style={{ fontSize: 15, color: "var(--pt-text-secondary)", marginBottom: 0 }}>
          Role-protected RBAC boundary shell. Full administrative dashboard is out of scope for Phase 1.
        </p>
      </div>

      {error && (
        <div role="alert" className="pt-error-summary mb-4">
          {error}
        </div>
      )}

      <div className="pt-card p-0 overflow-hidden mb-4">
        <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--pt-border)" }}>
          <span style={{ fontWeight: 500, fontSize: 15 }}>Accounts directory</span>
        </div>
        <div className="table-responsive">
          <table className="pt-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Roles</th>
                <th>Verification</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="text-center py-4" style={{ color: "var(--pt-text-muted)" }}>
                    Loading accounts...
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.email}</td>
                    <td>
                      <div className="d-flex flex-wrap gap-1">
                        {u.roles.map((r) => (
                          <span key={r} className="pt-pill pt-pill-accent" style={{ fontSize: 11 }}>
                            {r}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <span className={`pt-pill ${u.is_email_verified ? "pt-pill-success" : "pt-pill-warning"}`}>
                        {u.is_email_verified ? "Verified" : "Pending"}
                      </span>
                    </td>
                    <td>
                      <span className="pt-pill">
                        {u.is_suspended ? "Suspended" : u.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isAdmin && (
        <div className="pt-card p-0 overflow-hidden">
          <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--pt-border)" }}>
            <span style={{ fontWeight: 500, fontSize: 15 }}>System roles (Administrator only)</span>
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
