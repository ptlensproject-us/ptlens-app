import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Activity,
  LayoutGrid,
  LogOut,
  Menu,
  ShieldCheck,
  UserCircle2,
  X,
} from "lucide-react";
import { useAuth } from "../app/AuthContext";
import { useToast } from "../app/ToastContext";
import { PTLensLogo } from "../components/PTLensLogo";

export function AppLayout() {
  const { user, hasRole, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const canAccessAdmin = hasRole("ADMINISTRATOR", "SUPPORT");
  const primaryRole = user?.roles?.[0] || "CANDIDATE";

  async function handleSignOut() {
    await logout();
    showToast("Signed out of PTLens.", "info");
    navigate("/login", { replace: true });
  }

  const roleLabel = primaryRole.replace(/_/g, " ");

  return (
    <div className="pt-app-shell">
      {drawerOpen && (
        <div
          className="pt-sidebar-backdrop d-lg-none"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`pt-sidebar ${drawerOpen ? "open" : ""}`} aria-label="Main navigation">
        <div>
          <div className="d-flex align-items-center justify-content-between px-2 mb-3">
            <PTLensLogo />
            <button
              type="button"
              className="btn btn-sm d-lg-none p-1 border-0"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation menu"
            >
              <X size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <div className="pt-nav-section-label">Workspace</div>
          <nav aria-label="Workspace navigation">
            <NavLink
              to="/app"
              end
              className={({ isActive }) => `pt-nav-link ${isActive ? "active" : ""}`}
              onClick={() => setDrawerOpen(false)}
            >
              <LayoutGrid size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Overview</span>
            </NavLink>

            <NavLink
              to="/app/events"
              className={({ isActive }) => `pt-nav-link ${isActive ? "active" : ""}`}
              onClick={() => setDrawerOpen(false)}
            >
              <Activity size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Event capture</span>
            </NavLink>

            <NavLink
              to="/app/profile"
              className={({ isActive }) => `pt-nav-link ${isActive ? "active" : ""}`}
              onClick={() => setDrawerOpen(false)}
            >
              <UserCircle2 size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Profile</span>
            </NavLink>
          </nav>

          {canAccessAdmin && (
            <>
              <div className="pt-nav-section-label">Access control</div>
              <nav aria-label="Administration navigation">
                <NavLink
                  to="/app/admin"
                  className={({ isActive }) => `pt-nav-link ${isActive ? "active" : ""}`}
                  onClick={() => setDrawerOpen(false)}
                >
                  <ShieldCheck size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span>Administration</span>
                </NavLink>
              </nav>
            </>
          )}
        </div>

        <div style={{ borderTop: "1px solid var(--pt-border)", paddingTop: 12 }}>
          <div className="px-2 mb-2">
            <div
              style={{
                fontSize: 13,
                fontWeight: 500,
                color: "var(--pt-text-primary)",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {user?.profile?.display_name || user?.email}
            </div>
            <div style={{ fontSize: 12, color: "var(--pt-text-muted)", textTransform: "capitalize" }}>
              {roleLabel.toLowerCase()}
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="pt-nav-link w-100 text-start"
            style={{ background: "transparent", border: "1px solid transparent" }}
          >
            <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="d-flex flex-column" style={{ minWidth: 0 }}>
        <header className="pt-topbar">
          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              className="pt-btn pt-btn-ghost pt-btn-sm d-lg-none"
              style={{ padding: "0 8px", minHeight: 36 }}
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <span style={{ fontSize: 13, color: "var(--pt-text-muted)" }}>
              Phase 1 foundation
            </span>
          </div>

          <div className="d-flex align-items-center gap-2">
            <span className="pt-pill pt-pill-accent" style={{ textTransform: "capitalize" }}>
              {roleLabel.toLowerCase()}
            </span>
          </div>
        </header>

        <main className="pt-content pt-fade-in">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
