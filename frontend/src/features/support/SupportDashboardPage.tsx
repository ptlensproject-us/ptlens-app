import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  CreditCard,
  KeyRound,
  LifeBuoy,
  PlayCircle,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { supportService, type SupportDashboardResponse } from "../../services/endpoints";

export function SupportDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<SupportDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await supportService.getDashboard();
      setData(res);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const supportName =
    user?.profile?.first_name?.trim() ||
    user?.profile?.display_name?.trim() ||
    user?.email?.split("@")[0] ||
    "Support";

  const counts = data?.counts;

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <section
        className="pt-card d-flex flex-wrap align-items-center justify-content-between gap-3"
        style={{
          background: "var(--pt-surface-hero)",
          borderColor: "var(--pt-border)",
          padding: "24px 28px",
        }}
      >
        <div>
          <div style={{ fontSize: 13.5, fontWeight: 500, color: "var(--pt-primary)", marginBottom: 4 }}>
            Welcome back, {supportName}
          </div>
          <h1 className="pt-hero-title mb-1" style={{ fontSize: 26 }}>
            Support Workspace
          </h1>
          <p className="mb-0" style={{ fontSize: 14, color: "var(--pt-text-secondary)" }}>
            Manage candidate support, resolve access issues and monitor examination activity.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="btn btn-outline-secondary d-inline-flex align-items-center gap-2"
            style={{ borderRadius: "var(--pt-radius-sm)", fontSize: 13.5 }}
            onClick={load}
          >
            <RefreshCw size={15} aria-hidden="true" />
            Refresh
          </button>
          <Link
            to="/app/support/candidates"
            className="btn btn-primary d-inline-flex align-items-center gap-2 text-decoration-none"
            style={{
              background: "var(--pt-primary)",
              borderColor: "var(--pt-primary)",
              borderRadius: "var(--pt-radius-sm)",
              fontSize: 13.5,
              fontWeight: 500,
            }}
          >
            <Search size={15} aria-hidden="true" />
            Search Candidate
          </Link>
        </div>
      </section>

      {error && <div role="alert" className="pt-error-summary">{error}</div>}

      <div className="row g-3">
        {[
          { label: "Total Candidates", value: counts?.total_candidates ?? 0, icon: Users, bg: "var(--pt-primary-soft)", color: "var(--pt-primary)" },
          { label: "Support Requests", value: counts?.total_requests ?? 0, icon: LifeBuoy, bg: "var(--pt-info-bg)", color: "var(--pt-info)" },
          { label: "Escalated to Admin", value: counts?.escalated_requests ?? 0, icon: AlertTriangle, bg: "var(--pt-danger-bg)", color: "var(--pt-danger)" },
          { label: "Payment Issues", value: counts?.payment_issues ?? 0, icon: CreditCard, bg: "var(--pt-warning-bg)", color: "var(--pt-warning)" },
          { label: "Active Entitlements", value: counts?.active_entitlements ?? 0, icon: KeyRound, bg: "var(--pt-success-bg)", color: "var(--pt-success)" },
          { label: "In-Progress Attempts", value: counts?.in_progress_attempts ?? 0, icon: PlayCircle, bg: "var(--pt-primary-light)", color: "var(--pt-primary-deep)" },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="col-12 col-sm-6 col-xl-4">
              <div className="pt-card h-100 d-flex align-items-center gap-3">
                <div
                  className="d-flex align-items-center justify-content-center"
                  style={{ width: 44, height: 44, borderRadius: 12, background: card.bg, color: card.color, flexShrink: 0 }}
                >
                  <Icon size={20} aria-hidden="true" />
                </div>
                <div>
                  <div className="pt-caption">{card.label}</div>
                  <div style={{ fontSize: 25, fontWeight: 700, color: "var(--pt-text-primary)", lineHeight: 1.2 }}>
                    {loading ? <Skeleton width={38} height={24} /> : card.value}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="row g-3">
        <div className="col-12 col-lg-7">
          <div className="pt-card h-100 p-0 overflow-hidden">
            <div className="d-flex justify-content-between align-items-center" style={{ padding: "16px 20px", borderBottom: "1px solid var(--pt-border)" }}>
              <h2 className="pt-section-title mb-0" style={{ fontSize: 17 }}>Recent Support Requests</h2>
              <Link to="/app/support/requests" className="small text-decoration-none" style={{ color: "var(--pt-primary)" }}>
                View All →
              </Link>
            </div>
            <div className="p-3">
              {loading ? (
                <Skeleton width="100%" height={44} />
              ) : (data?.recent_requests ?? []).length === 0 ? (
                <EmptyState icon={<LifeBuoy size={22} aria-hidden="true" />} title="No support requests" description="Candidate notes and escalations will appear here." />
              ) : (
                <div className="d-flex flex-column gap-2">
                  {(data?.recent_requests ?? []).map((r) => (
                    <div key={r.id} className="p-2 rounded border" style={{ borderColor: "var(--pt-border)" }}>
                      <div className="d-flex justify-content-between small">
                        <span className="fw-medium">{r.candidate_email} · {r.category}</span>
                        {r.escalated_to_admin && (
                          <span style={{ color: "var(--pt-danger)", fontWeight: 600, fontSize: 11 }}>Escalated</span>
                        )}
                      </div>
                      <div className="pt-caption text-truncate">{r.note}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="col-12 col-lg-5">
          <div className="pt-card h-100">
            <h2 className="pt-section-title mb-3" style={{ fontSize: 17 }}>Quick Actions</h2>
            <div className="d-flex flex-column gap-2">
              {[
                { label: "Search Candidate", to: "/app/support/candidates", icon: Users },
                { label: "Check Payment & Access", to: "/app/support/payments", icon: CreditCard },
                { label: "Inspect Examination Attempt", to: "/app/support/attempts", icon: PlayCircle },
                { label: "Open Activity & Events", to: "/app/support/activity", icon: RefreshCw },
                { label: "Manage Support Requests", to: "/app/support/requests", icon: LifeBuoy },
              ].map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.label}
                    to={action.to}
                    className="d-flex align-items-center justify-content-between text-decoration-none"
                    style={{
                      padding: "10px 12px",
                      borderRadius: "var(--pt-radius-sm)",
                      border: "1px solid var(--pt-border)",
                      color: "var(--pt-text-primary)",
                      fontSize: 13.5,
                      fontWeight: 500,
                    }}
                  >
                    <span className="d-inline-flex align-items-center gap-2">
                      <Icon size={16} style={{ color: "var(--pt-primary)" }} aria-hidden="true" />
                      {action.label}
                    </span>
                    <ArrowRight size={14} style={{ color: "var(--pt-text-muted)" }} aria-hidden="true" />
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
