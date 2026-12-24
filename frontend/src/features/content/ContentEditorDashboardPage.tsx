import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  FileEdit,
  FilePlus2,
  RefreshCw,
  RotateCcw,
  Send,
  Tags,
  Upload,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { questionsService } from "../../services/endpoints";
import type { EditorDashboardSummary, QuestionStatus } from "../../types";

function getStatusBadge(status: QuestionStatus): React.CSSProperties {
  switch (status) {
    case "APPROVED":
      return { background: "var(--pt-success-bg)", color: "var(--pt-success)" };
    case "REVIEW":
      return { background: "var(--pt-warning-bg)", color: "var(--pt-warning)" };
    case "RETIRED":
      return { background: "var(--pt-surface-secondary)", color: "var(--pt-text-muted)" };
    default:
      return { background: "var(--pt-primary-soft)", color: "var(--pt-primary-deep)" };
  }
}

function getProgressBarColor(status: QuestionStatus): string {
  switch (status) {
    case "APPROVED":
      return "var(--pt-chart-green)";
    case "REVIEW":
      return "var(--pt-chart-orange)";
    case "RETIRED":
      return "var(--pt-text-muted)";
    default:
      return "var(--pt-chart-purple)";
  }
}

function formatActionLabel(action: string): string {
  return action
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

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

export function ContentEditorDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<EditorDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await questionsService.getEditorDashboard();
      setData(res);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const editorName =
    user?.profile?.first_name?.trim() ||
    user?.profile?.display_name?.trim() ||
    user?.email?.split("@")[0] ||
    "Editor";

  const counts = data?.counts;
  const totalForBar = Math.max(1, counts?.total_questions ?? 0);

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      {/* Welcome hero */}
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
            Welcome back, {editorName}
          </div>
          <h1 className="pt-hero-title mb-1" style={{ fontSize: 26 }}>
            Content Editor Workspace
          </h1>
          <p className="mb-0" style={{ fontSize: 14, color: "var(--pt-text-secondary)" }}>
            Manage your examination content, organize questions and prepare them for review.
          </p>
        </div>

        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="btn btn-outline-secondary d-inline-flex align-items-center gap-2"
            style={{ borderRadius: "var(--pt-radius-sm)", fontSize: 13.5 }}
            onClick={loadDashboard}
          >
            <RefreshCw size={15} aria-hidden="true" />
            Refresh
          </button>
          <Link
            to="/app/editor/questions/create"
            className="btn btn-primary d-inline-flex align-items-center gap-2 text-decoration-none"
            style={{
              background: "var(--pt-primary)",
              borderColor: "var(--pt-primary)",
              borderRadius: "var(--pt-radius-sm)",
              fontSize: 13.5,
              fontWeight: 500,
            }}
          >
            <FilePlus2 size={16} aria-hidden="true" />
            Create Question
          </Link>
        </div>
      </section>

      {error && (
        <div role="alert" className="pt-error-summary">
          {error}
        </div>
      )}

      {/* 5 KPI Summary Cards */}
      <div className="row g-3">
        {[
          {
            label: "Total Questions",
            value: counts?.total_questions ?? 0,
            icon: BookOpen,
            bg: "var(--pt-primary-soft)",
            color: "var(--pt-primary)",
          },
          {
            label: "Draft Questions",
            value: counts?.draft_questions ?? 0,
            icon: FileEdit,
            bg: "var(--pt-info-bg)",
            color: "var(--pt-info)",
          },
          {
            label: "Submitted for Review",
            value: counts?.in_review_questions ?? 0,
            icon: Send,
            bg: "var(--pt-warning-bg)",
            color: "var(--pt-warning)",
          },
          {
            label: "Approved Questions",
            value: counts?.approved_questions ?? 0,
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
            <div key={card.label} className="col-12 col-sm-6 col-xl">
              <div className="pt-card h-100 d-flex align-items-center gap-3" style={{ padding: "16px 18px" }}>
                <div
                  className="d-flex align-items-center justify-content-center"
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 11,
                    background: card.bg,
                    color: card.color,
                    flexShrink: 0,
                  }}
                >
                  <Icon size={19} aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="pt-caption text-truncate">{card.label}</div>
                  <div style={{ fontSize: 25, fontWeight: 700, color: "var(--pt-text-primary)", lineHeight: 1.2 }}>
                    {loading ? <Skeleton width={36} height={24} /> : card.value}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Middle Row: Content Progress + Quick Actions */}
      <div className="row g-3">
        <div className="col-12 col-lg-7">
          <div className="pt-card h-100">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="pt-section-title mb-0" style={{ fontSize: 17 }}>
                Content Progress
              </h2>
              <span className="pt-caption">
                {counts?.total_questions ?? 0} total item{counts?.total_questions === 1 ? "" : "s"}
              </span>
            </div>

            {loading ? (
              <div className="d-flex flex-column gap-3">
                <Skeleton width="100%" height={18} />
                <Skeleton width="100%" height={18} />
                <Skeleton width="100%" height={18} />
              </div>
            ) : (
              <div className="d-flex flex-column" style={{ gap: 14 }}>
                {(data?.content_progress ?? []).map((row) => {
                  const pct = counts?.total_questions
                    ? Math.round((row.count / totalForBar) * 100)
                    : 0;
                  return (
                    <div key={row.status}>
                      <div className="d-flex justify-content-between align-items-center mb-1" style={{ fontSize: 13.5 }}>
                        <span style={{ color: "var(--pt-text-primary)", fontWeight: 500 }}>{row.label}</span>
                        <span style={{ color: "var(--pt-text-secondary)" }}>
                          {row.count} ({pct}%)
                        </span>
                      </div>
                      <div
                        style={{
                          height: 8,
                          borderRadius: 999,
                          background: "var(--pt-surface-secondary)",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${pct}%`,
                            height: "100%",
                            borderRadius: 999,
                            background: getProgressBarColor(row.status),
                            transition: "width 240ms ease",
                          }}
                        />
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
            <h2 className="pt-section-title mb-3" style={{ fontSize: 17 }}>
              Quick Actions
            </h2>
            <div className="d-flex flex-column" style={{ gap: 8 }}>
              {[
                { label: "Create New Question", to: "/app/editor/questions/create", icon: FilePlus2 },
                { label: "View Question Bank", to: "/app/editor/questions", icon: BookOpen },
                { label: "Manage Taxonomy & Tags", to: "/app/editor/taxonomy", icon: Tags },
                { label: "View Drafts", to: "/app/editor/drafts", icon: FileEdit },
                { label: "Submitted for Review", to: "/app/editor/submissions", icon: Send },
                { label: "Import Questions (CSV/Excel)", to: "/app/editor/import", icon: Upload },
                { label: "Export Questions", to: "/app/editor/exports", icon: Download },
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
                      transition: "background 150ms ease, border-color 150ms ease",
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

      {/* Bottom Row: Work Queue + Recent Activity */}
      <div className="row g-3">
        <div className="col-12 col-lg-7">
          <div className="pt-card h-100 p-0 overflow-hidden">
            <div
              className="d-flex align-items-center justify-content-between"
              style={{ padding: "16px 20px", borderBottom: "1px solid var(--pt-border)" }}
            >
              <h2 className="pt-section-title mb-0" style={{ fontSize: 17 }}>
                Work Queue
              </h2>
              <Link to="/app/editor/drafts" className="small text-decoration-none" style={{ color: "var(--pt-primary)" }}>
                View Drafts →
              </Link>
            </div>
            <div className="p-3">
              {loading ? (
                <div className="d-flex flex-column gap-2">
                  <Skeleton width="100%" height={44} />
                  <Skeleton width="100%" height={44} />
                </div>
              ) : (data?.work_queue ?? []).length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 size={22} aria-hidden="true" />}
                  title="All caught up"
                  description="No returned revisions or incomplete drafts are currently waiting."
                />
              ) : (
                <div className="d-flex flex-column" style={{ gap: 10 }}>
                  {(data?.work_queue ?? []).map((item) => (
                    <Link
                      key={item.id}
                      to={`/app/editor/questions/${item.id}`}
                      className="d-flex align-items-start justify-content-between gap-3 text-decoration-none"
                      style={{
                        padding: "12px 14px",
                        borderRadius: "var(--pt-radius-sm)",
                        border: "1px solid var(--pt-border)",
                        background: item.type === "RETURNED" ? "var(--pt-danger-bg)" : "var(--pt-surface-secondary)",
                      }}
                    >
                      <div className="min-w-0">
                        <div className="d-flex align-items-center gap-2 mb-1">
                          <span style={{ fontFamily: "monospace", fontSize: 12, color: "var(--pt-text-secondary)" }}>
                            {item.question_code}
                          </span>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              padding: "1px 7px",
                              borderRadius: 999,
                              background: item.type === "RETURNED" ? "#fff" : "var(--pt-primary-soft)",
                              color: item.type === "RETURNED" ? "var(--pt-danger)" : "var(--pt-primary-deep)",
                            }}
                          >
                            {item.type === "RETURNED"
                              ? "Returned for revision"
                              : item.type === "MISSING_TAGS"
                                ? "Missing tags"
                                : "Draft"}
                          </span>
                        </div>
                        <div style={{ fontSize: 13.5, fontWeight: 500, color: "var(--pt-text-primary)" }}>
                          {item.title}
                        </div>
                        <div className="pt-caption mt-1">{item.detail}</div>
                      </div>
                      <AlertCircle
                        size={16}
                        style={{
                          color: item.type === "RETURNED" ? "var(--pt-danger)" : "var(--pt-text-muted)",
                          flexShrink: 0,
                          marginTop: 2,
                        }}
                        aria-hidden="true"
                      />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="col-12 col-lg-5">
          <div className="pt-card h-100 p-0 overflow-hidden">
            <div
              className="d-flex align-items-center justify-content-between"
              style={{ padding: "16px 20px", borderBottom: "1px solid var(--pt-border)" }}
            >
              <h2 className="pt-section-title mb-0" style={{ fontSize: 17 }}>
                Recent Activity
              </h2>
            </div>
            <div className="p-3">
              {loading ? (
                <div className="d-flex flex-column gap-2">
                  <Skeleton width="100%" height={36} />
                  <Skeleton width="100%" height={36} />
                  <Skeleton width="100%" height={36} />
                </div>
              ) : (data?.recent_activity ?? []).length === 0 ? (
                <EmptyState
                  icon={<Clock size={22} aria-hidden="true" />}
                  title="No activity yet"
                  description="Content creation, edits, and review submissions will appear here."
                />
              ) : (
                <div className="d-flex flex-column" style={{ gap: 10 }}>
                  {(data?.recent_activity ?? []).map((act) => (
                    <div
                      key={act.id}
                      style={{
                        paddingBottom: 10,
                        borderBottom: "1px solid var(--pt-border)",
                      }}
                    >
                      <div className="d-flex justify-content-between gap-2" style={{ fontSize: 13 }}>
                        <span style={{ fontWeight: 500, color: "var(--pt-text-primary)" }}>
                          {formatActionLabel(act.action)}
                          {act.question_code ? ` · ${act.question_code}` : ""}
                        </span>
                        <span className="pt-caption" style={{ whiteSpace: "nowrap" }}>
                          {formatDate(act.created_at)}
                        </span>
                      </div>
                      <div className="pt-caption mt-1">
                        {act.actor_email || "System"}
                        {act.reason ? ` — ${act.reason}` : ""}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Questions Table */}
      <div className="pt-card p-0 overflow-hidden">
        <div
          className="d-flex align-items-center justify-content-between"
          style={{ padding: "16px 20px", borderBottom: "1px solid var(--pt-border)" }}
        >
          <h2 className="pt-section-title mb-0" style={{ fontSize: 17 }}>
            Recent Questions
          </h2>
          <Link to="/app/editor/questions" className="small text-decoration-none" style={{ color: "var(--pt-primary)" }}>
            Open Question Bank →
          </Link>
        </div>
        <div className="table-responsive">
          <table className="table mb-0 align-middle">
            <thead>
              <tr style={{ background: "var(--pt-surface-secondary)" }}>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)", padding: "12px 20px" }}>
                  Question ID
                </th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Preview</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Subject</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Difficulty</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Status</th>
                <th style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)" }}>Last Updated</th>
                <th className="text-end" style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-text-secondary)", paddingRight: 20 }}>
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ padding: 20 }}>
                    <Skeleton width="100%" height={24} />
                  </td>
                </tr>
              ) : (data?.recent_questions ?? []).length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: 28 }}>
                    <EmptyState
                      icon={<BookOpen size={24} aria-hidden="true" />}
                      title="No questions yet"
                      description="Create your first draft question or import a CSV/Excel batch to get started."
                    />
                  </td>
                </tr>
              ) : (
                (data?.recent_questions ?? []).map((q) => (
                  <tr key={q.id} style={{ borderColor: "var(--pt-border)" }}>
                    <td style={{ padding: "12px 20px", fontFamily: "monospace", fontSize: 12.5, color: "var(--pt-text-secondary)" }}>
                      {q.question_code}
                    </td>
                    <td style={{ fontSize: 13.5, color: "var(--pt-text-primary)", maxWidth: 360 }}>
                      <div className="text-truncate">{q.stem_preview || "—"}</div>
                    </td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)" }}>{q.subject || "—"}</td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)" }}>{q.difficulty_label || "—"}</td>
                    <td>
                      <span
                        style={{
                          ...getStatusBadge(q.status),
                          padding: "3px 10px",
                          borderRadius: 999,
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        {q.status}
                      </span>
                    </td>
                    <td style={{ fontSize: 13, color: "var(--pt-text-secondary)", whiteSpace: "nowrap" }}>
                      {formatDate(q.updated_at)}
                    </td>
                    <td className="text-end" style={{ paddingRight: 20 }}>
                      <Link
                        to={`/app/editor/questions/${q.id}`}
                        className="btn btn-sm btn-outline-secondary"
                        style={{ fontSize: 12 }}
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
