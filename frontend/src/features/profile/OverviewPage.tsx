import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowRight, CheckCircle2, ShieldCheck, UserCircle2 } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { systemService } from "../../services/endpoints";
import type { HealthResponse } from "../../types";

export function OverviewPage() {
  const { user, hasRole } = useAuth();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);

  useEffect(() => {
    systemService
      .health()
      .then(setHealth)
      .catch(() => setHealthError(true));
  }, []);

  const canAccessAdmin = hasRole("ADMINISTRATOR", "SUPPORT");

  return (
    <div>
      <div className="mb-4">
        <h1 style={{ fontSize: 28, marginBottom: 6 }}>Workspace overview</h1>
        <p style={{ fontSize: 15, color: "var(--pt-text-secondary)", marginBottom: 0 }}>
          Authenticated Phase 1 foundation shell for PTLens.
        </p>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <div className="pt-card-compact h-100">
            <div style={{ fontSize: 13, color: "var(--pt-text-muted)", marginBottom: 8 }}>
              Account status
            </div>
            <div className="d-flex align-items-center gap-2 mb-1">
              <span
                className={`pt-pill ${
                  user?.is_email_verified ? "pt-pill-success" : "pt-pill-warning"
                }`}
              >
                <span className="pt-dot" />
                {user?.is_email_verified ? "Email verified" : "Verification pending"}
              </span>
            </div>
            <div className="pt-mono mt-2" style={{ fontSize: 12, color: "var(--pt-text-muted)" }}>
              {user?.id}
            </div>
          </div>
        </div>

        <div className="col-md-4">
          <div className="pt-card-compact h-100">
            <div style={{ fontSize: 13, color: "var(--pt-text-muted)", marginBottom: 8 }}>
              Assigned role
            </div>
            <div style={{ fontSize: 20, fontWeight: 500, fontFamily: "var(--pt-font-display)", textTransform: "capitalize" }}>
              {(user?.roles?.[0] || "CANDIDATE").replace(/_/g, " ").toLowerCase()}
            </div>
            <div className="pt-tabular mt-1" style={{ fontSize: 13, color: "var(--pt-text-muted)" }}>
              {user?.permissions?.length || 0} active permissions
            </div>
          </div>
        </div>

        <div className="col-md-4">
          <div className="pt-card-compact h-100">
            <div style={{ fontSize: 13, color: "var(--pt-text-muted)", marginBottom: 8 }}>
              API &amp; database health
            </div>
            {healthError ? (
              <span className="pt-pill pt-pill-warning">Unable to reach health endpoint</span>
            ) : !health ? (
              <span style={{ fontSize: 13, color: "var(--pt-text-muted)" }}>Checking services...</span>
            ) : (
              <div>
                <div className="d-flex align-items-center gap-2">
                  <CheckCircle2 size={16} strokeWidth={1.75} style={{ color: "var(--pt-success)" }} aria-hidden="true" />
                  <span style={{ fontWeight: 500, fontSize: 14 }}>
                    {health.status === "ok" ? "Operational" : "Degraded"}
                  </span>
                </div>
                <div className="pt-mono mt-1" style={{ fontSize: 12, color: "var(--pt-text-muted)" }}>
                  DB: {health.checks.database} · Cache: {health.checks.cache}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="pt-card">
        <h2 style={{ fontSize: 18, marginBottom: 16 }}>Phase 1 modules</h2>
        <div className="row g-3">
          <div className="col-md-4">
            <Link
              to="/app/events"
              className="d-flex flex-column justify-content-between p-3 h-100"
              style={{
                border: "1px solid var(--pt-border)",
                borderRadius: "var(--pt-radius-md)",
                textDecoration: "none",
                color: "inherit",
              }}
            >
              <div>
                <Activity size={18} strokeWidth={1.75} style={{ color: "var(--pt-accent)", marginBottom: 10 }} aria-hidden="true" />
                <div style={{ fontWeight: 500, marginBottom: 4 }}>Event capture sandbox</div>
                <p style={{ fontSize: 13, color: "var(--pt-text-secondary)", marginBottom: 12 }}>
                  Submit append-only telemetry events and verify idempotency and server timestamps.
                </p>
              </div>
              <span className="d-inline-flex align-items-center gap-1" style={{ fontSize: 13, fontWeight: 500, color: "var(--pt-accent)" }}>
                Open sandbox <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
              </span>
            </Link>
          </div>

          <div className="col-md-4">
            <Link
              to="/app/profile"
              className="d-flex flex-column justify-content-between p-3 h-100"
              style={{
                border: "1px solid var(--pt-border)",
                borderRadius: "var(--pt-radius-md)",
                textDecoration: "none",
                color: "inherit",
              }}
            >
              <div>
                <UserCircle2 size={18} strokeWidth={1.75} style={{ color: "var(--pt-accent)", marginBottom: 10 }} aria-hidden="true" />
                <div style={{ fontWeight: 500, marginBottom: 4 }}>Profile &amp; security</div>
                <p style={{ fontSize: 13, color: "var(--pt-text-secondary)", marginBottom: 12 }}>
                  Update personal profile details, optional exam target fields, and password.
                </p>
              </div>
              <span className="d-inline-flex align-items-center gap-1" style={{ fontSize: 13, fontWeight: 500, color: "var(--pt-accent)" }}>
                Manage profile <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
              </span>
            </Link>
          </div>

          <div className="col-md-4">
            {canAccessAdmin ? (
              <Link
                to="/app/admin"
                className="d-flex flex-column justify-content-between p-3 h-100"
                style={{
                  border: "1px solid var(--pt-border)",
                  borderRadius: "var(--pt-radius-md)",
                  textDecoration: "none",
                  color: "inherit",
                }}
              >
                <div>
                  <ShieldCheck size={18} strokeWidth={1.75} style={{ color: "var(--pt-accent)", marginBottom: 10 }} aria-hidden="true" />
                  <div style={{ fontWeight: 500, marginBottom: 4 }}>Access control</div>
                  <p style={{ fontSize: 13, color: "var(--pt-text-secondary)", marginBottom: 12 }}>
                    Review role boundaries, users, and restricted RBAC permissions.
                  </p>
                </div>
                <span className="d-inline-flex align-items-center gap-1" style={{ fontSize: 13, fontWeight: 500, color: "var(--pt-accent)" }}>
                  Open console <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
                </span>
              </Link>
            ) : (
              <div
                className="d-flex flex-column justify-content-between p-3 h-100"
                style={{
                  border: "1px solid var(--pt-border)",
                  borderRadius: "var(--pt-radius-md)",
                  backgroundColor: "var(--pt-bg-canvas)",
                }}
              >
                <div>
                  <ShieldCheck size={18} strokeWidth={1.75} style={{ color: "var(--pt-text-muted)", marginBottom: 10 }} aria-hidden="true" />
                  <div style={{ fontWeight: 500, marginBottom: 4 }}>Future exam modules</div>
                  <p style={{ fontSize: 13, color: "var(--pt-text-secondary)", marginBottom: 0 }}>
                    Question bank, timed examination player, scoring, and diagnostic reports are scheduled for upcoming phases.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
