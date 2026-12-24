import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { reviewerService } from "../../services/endpoints";
import type { ReviewerDashboardResponse } from "../../types";

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

export function ReviewerDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<ReviewerDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await reviewerService.getDashboard();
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

  const reviewerName =
    user?.profile?.first_name?.trim() ||
    user?.profile?.display_name?.trim() ||
    user?.email?.split("@")[0] ||
    "Reviewer";

  const counts = data?.counts;
  const totalDist = Math.max(
    1,
    (data?.status_distribution ?? []).reduce((sum, item) => sum + item.count, 0)
  );

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      {/* Welcome Banner */}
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
            Welcome back, {reviewerName}
          </div>
          <h1 className="pt-hero-title mb-1" style={{ fontSize: 26 }}>
            Reviewer Workspace
          </h1>
          <p className="mb-0" style={{ fontSize: 14, color: "var(--pt-text-secondary)" }}>
            Review examination content, validate question quality and maintain assessment standards.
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
            to="/app/reviewer/pending-reviews"
            className="btn btn-primary d-inline-flex align-items-center gap-2 text-decoration-none"
            style={{
              background: "var(--pt-primary)",
              borderColor: "var(--pt-primary)",
              borderRadius: "var(--pt-radius-sm)",
              fontSize: 13.5,
              fontWeight: 500,
            }}
          >
            <ClipboardCheck size={16} aria-hidden="true" />
            Open Pending Reviews
          </Link>
        </div>
      </section>

      {error && <div role="alert" className="pt-error-summary">{error}</div>}

      {/* KPI Cards */}
      <div className="row g-3">
        {[
          {
            label: "Pending Reviews",
            value: counts?.pending_reviews ?? 0,
            icon: Clock,
            bg: "var(--pt-warning-bg)",
            color: "var(--pt-warning)",
          },
          {
            label: "My Decisions",
            value: counts?.my_decisions ?? 0,
            icon: ClipboardCheck,
            bg: "var(--pt-primary-soft)",
            color: "var(--pt-primary)",
          },
          {
            label: "Approved Total",
            value: counts?.approved_total ?? 0,
            icon: CheckCircle2,
            bg: "var(--pt-success-bg)",
            color: "var(--pt-success)",
          },
          {
            label: "Returned for Revision",
            value: counts?.returned_for_revision ?? 0,
            icon: RotateCcw,
            bg: "var(--pt-danger-bg)",
            color: "var(--pt-danger)",
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="col-12 col-sm-6 col-xl-3">
              <div className="pt-card h-100 d-flex align-items-center gap-3">
                <div
                  className="d-flex align-items-center justify-content-center"
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    background: card.bg,
                    color: card.color,
                    flexShrink: 0,
                  }}
                >
                  <Icon size={20} aria-hidden="true" />
                </div>
                <div>
                  <div className="pt-caption">{card.label}</div>
                  <div style={{ fontSize: 26, fontWeight: 700, color: "var(--pt-text-primary)", lineHeight: 1.2 }}>
                    {loading ? <Skeleton width={38} height={24} /> : card.value}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Distribution + Quick Actions */}
      <div className="row g-3">
        <div className="col-12 col-lg-7">
          <div className="pt-card h-100">
            <h2 className="pt-section-title mb-3" style={{ fontSize: 17 }}>
              Review Status Distribution
            </h2>
            {loading ? (
              <div className="d-flex flex-column gap-3">
                <Skeleton width="100%" height={18} />
                <Skeleton width="100%" height={18} />
              </div>
            ) : (
              <div className="d-flex flex-column" style={{ gap: 14 }}>
                {(data?.status_distribution ?? []).map((row) => {
                  const pct = Math.round((row.count / totalDist) * 100);
                  const barColor =
                    row.status === "APPROVED"
                      ? "var(--pt-chart-green)"
                      : row.status === "REVIEW"
                        ? "var(--pt-chart-orange)"
                        : "var(--pt-chart-rose)";
                  return (
                    <div key={row.status}>
                      <div className="d-flex justify-content-between mb-1" style={{ fontSize: 13.5 }}>
                        <span className="fw-medium">{row.label}</span>
                        <span style={{ color: "var(--pt-text-secondary)" }}>{row.count} ({pct}%)</span>
                      </div>
                      <div style={{ height: 8, borderRadius: 999, background: "var(--pt-surface-secondary)", overflow: "hidden" }}>
                        <div style={{ width: `${pct}%`, height: "100%", borderRadius: 999, background: barColor }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="col-12 col-lg-5">
          <div className="pt-card h-100">
            <h2 className="pt-section-title mb-3" style={{ fontSize: 17 }}>Quick Actions</h2>
            <div className="d-flex flex-column gap-2">
              {[
                { label: "Open Pending Reviews", to: "/app/reviewer/pending-reviews", icon: Clock },
                { label: "Continue My Reviews", to: "/app/reviewer/my-reviews", icon: ClipboardCheck },
                { label: "View Review History", to: "/app/reviewer/history", icon: FileText },
                { label: "Open Workload Queue", to: "/app/reviewer/queue", icon: CheckCircle2 },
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

      {/* Recently Submitted + Recent Decisions */}
      <div className="row g-3">
        <div className="col-12 col-lg-7">
          <div className="pt-card h-100 p-0 overflow-hidden">
            <div
              className="d-flex align-items-center justify-content-between"
              style={{ padding: "16px 20px", borderBottom: "1px solid var(--pt-border)" }}
            >
              <h2 className="pt-section-title mb-0" style={{ fontSize: 17 }}>
                Recently Submitted for Review
              </h2>
              <Link to="/app/reviewer/pending-reviews" className="small text-decoration-none" style={{ color: "var(--pt-primary)" }}>
                View All →
              </Link>
            </div>
            <div className="p-3">
              {loading ? (
                <Skeleton width="100%" height={44} />
              ) : (data?.recently_submitted ?? []).length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 size={22} aria-hidden="true" />}
                  title="Queue is clear"
                  description="No questions are currently awaiting review."
                />
              ) : (
                <div className="d-flex flex-column gap-2">
                  {(data?.recently_submitted ?? []).map((q) => (
                    <Link
                      key={q.id}
                      to={`/app/reviewer/reviews/${q.id}`}
                      className="d-flex align-items-center justify-content-between gap-3 text-decoration-none p-2 rounded border"
                      style={{ borderColor: "var(--pt-border)", color: "inherit" }}
                    >
                      <div className="min-w-0">
                        <div className="d-flex align-items-center gap-2">
                          <span className="font-monospace small text-muted">{q.question_code}</span>
                          <span className="pt-pill pt-pill-warning" style={{ fontSize: 11 }}>v{q.version_number}</span>
                        </div>
                        <div className="small fw-medium text-truncate">{q.stem_preview || "—"}</div>
                        <div className="pt-caption">By {q.submitted_by} · {formatDate(q.submitted_at)}</div>
                      </div>
                      <span className="btn btn-sm btn-outline-secondary" style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                        Review
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="col-12 col-lg-5">
          <div className="pt-card h-100 p-0 overflow-hidden">
            <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--pt-border)" }}>
              <h2 className="pt-section-title mb-0" style={{ fontSize: 17 }}>
                Recent Review Decisions
              </h2>
            </div>
            <div className="p-3">
              {loading ? (
                <Skeleton width="100%" height={40} />
              ) : (data?.recent_decisions ?? []).length === 0 ? (
                <EmptyState
                  icon={<FileText size={22} aria-hidden="true" />}
                  title="No decisions yet"
                  description="Approvals and revision requests will appear here."
                />
              ) : (
                <div className="d-flex flex-column gap-2">
                  {(data?.recent_decisions ?? []).map((d) => (
                    <div key={d.id} className="pb-2" style={{ borderBottom: "1px solid var(--pt-border)" }}>
                      <div className="d-flex justify-content-between small">
                        <span className="fw-medium">
                          {d.question_code} · {d.action === "APPROVED" ? "Approved" : "Returned"}
                        </span>
                        <span className="pt-caption">{formatDate(d.created_at)}</span>
                      </div>
                      <div className="pt-caption text-truncate">{d.comment || "No comment"}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
