import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  PlayCircle,
  Users,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { ActivityChart } from "../../components/dashboard/ActivityChart";
import { AttemptOutcomes } from "../../components/dashboard/AttemptOutcomes";
import { HeroIllustration } from "../../components/dashboard/HeroIllustration";
import { MetricCard } from "../../components/dashboard/MetricCard";
import { QuickActions } from "../../components/dashboard/QuickActions";
import { RecentAttemptsTable } from "../../components/dashboard/RecentAttemptsTable";
import { extractApiErrorMessage } from "../../services/api";
import { analyticsService } from "../../services/endpoints";
import type {
  AdminAnalyticsSummary,
  AssessmentActivityResponse,
  AttemptOutcomesResponse,
  RecentAttemptsResponse,
} from "../../types";

function getGreetingPrefix(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

export function AdminDashboardPage() {
  const { user } = useAuth();

  const [summary, setSummary] = useState<AdminAnalyticsSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [range, setRange] = useState<"7d" | "30d" | "90d">("30d");
  const [activity, setActivity] = useState<AssessmentActivityResponse | null>(null);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState<string | null>(null);

  const [outcomes, setOutcomes] = useState<AttemptOutcomesResponse | null>(null);
  const [outcomesLoading, setOutcomesLoading] = useState(true);
  const [outcomesError, setOutcomesError] = useState<string | null>(null);

  const [attempts, setAttempts] = useState<RecentAttemptsResponse | null>(null);
  const [attemptsLoading, setAttemptsLoading] = useState(true);
  const [attemptsError, setAttemptsError] = useState<string | null>(null);
  const [attemptSearch, setAttemptSearch] = useState("");
  const [attemptStatus, setAttemptStatus] = useState("");
  const [attemptOrdering, setAttemptOrdering] = useState("-last_event_at");
  const [attemptPage, setAttemptPage] = useState(1);

  const displayName =
    user?.profile?.display_name ||
    `${user?.profile?.first_name || ""} ${user?.profile?.last_name || ""}`.trim() ||
    user?.email?.split("@")[0] ||
    "Administrator";

  // Load summary + outcomes once
  useEffect(() => {
    let active = true;
    setSummaryLoading(true);
    setSummaryError(null);
    analyticsService
      .getSummary()
      .then((res) => {
        if (active) setSummary(res);
      })
      .catch((err) => {
        if (active) setSummaryError(extractApiErrorMessage(err));
      })
      .finally(() => {
        if (active) setSummaryLoading(false);
      });

    setOutcomesLoading(true);
    setOutcomesError(null);
    analyticsService
      .getAttemptOutcomes()
      .then((res) => {
        if (active) setOutcomes(res);
      })
      .catch((err) => {
        if (active) setOutcomesError(extractApiErrorMessage(err));
      })
      .finally(() => {
        if (active) setOutcomesLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Load activity time-series when date range changes
  useEffect(() => {
    let active = true;
    setActivityLoading(true);
    setActivityError(null);
    analyticsService
      .getAssessmentActivity(range)
      .then((res) => {
        if (active) setActivity(res);
      })
      .catch((err) => {
        if (active) setActivityError(extractApiErrorMessage(err));
      })
      .finally(() => {
        if (active) setActivityLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range]);

  // Load recent attempts with debounced search, status filter, ordering, and pagination
  const loadRecentAttempts = useCallback(async () => {
    setAttemptsLoading(true);
    setAttemptsError(null);
    try {
      const res = await analyticsService.getRecentAttempts({
        search: attemptSearch.trim() || undefined,
        status: attemptStatus || undefined,
        ordering: attemptOrdering,
        page: attemptPage,
        page_size: 5,
      });
      setAttempts(res);
    } catch (err) {
      setAttemptsError(extractApiErrorMessage(err));
    } finally {
      setAttemptsLoading(false);
    }
  }, [attemptSearch, attemptStatus, attemptOrdering, attemptPage]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadRecentAttempts();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [loadRecentAttempts]);

  const m = summary?.metrics;

  return (
    <div className="d-flex flex-column" style={{ gap: 24 }}>
      {/* 1. Welcome Hero Banner */}
      <section className="pt-hero-banner" aria-label="Platform Overview">
        <div style={{ maxWidth: 620 }}>
          <div className="pt-hero-greeting">
            {getGreetingPrefix()}, {displayName}
          </div>
          <h1 className="pt-hero-title">Platform Overview</h1>
          <p className="pt-hero-desc">
            Monitor candidates, assessments, attempts and platform performance.
          </p>
        </div>
        <HeroIllustration />
      </section>

      {summaryError && (
        <div role="alert" className="pt-error-summary">
          Failed to load dashboard metrics: {summaryError}
        </div>
      )}

      {/* 2. Five KPI Cards (real PostgreSQL data) */}
      <section className="pt-kpi-grid" aria-label="Key Platform Metrics">
        <MetricCard
          label="Registered Candidates"
          value={m?.registered_candidates.value ?? null}
          growthPct={m?.registered_candidates.growth_pct}
          comparisonPeriod={m?.registered_candidates.comparison_period}
          available={m?.registered_candidates.available ?? true}
          loading={summaryLoading}
          accent="purple"
          icon={<Users size={22} strokeWidth={1.75} />}
        />
        <MetricCard
          label="Total Questions"
          value={m?.total_questions.value ?? null}
          growthPct={m?.total_questions.growth_pct}
          comparisonPeriod={m?.total_questions.comparison_period}
          available={m?.total_questions.available ?? true}
          loading={summaryLoading}
          accent="amber"
          icon={<BookOpen size={22} strokeWidth={1.75} />}
        />
        <MetricCard
          label="Published Assessments"
          value={m?.published_assessments.value ?? null}
          growthPct={m?.published_assessments.growth_pct}
          comparisonPeriod={m?.published_assessments.comparison_period}
          available={m?.published_assessments.available ?? true}
          loading={summaryLoading}
          accent="green"
          icon={<ClipboardCheck size={22} strokeWidth={1.75} />}
        />
        <MetricCard
          label="Total Attempts"
          value={m?.total_attempts.value ?? null}
          growthPct={m?.total_attempts.growth_pct}
          comparisonPeriod={m?.total_attempts.comparison_period}
          available={m?.total_attempts.available ?? true}
          loading={summaryLoading}
          accent="rose"
          note={m?.total_attempts.note}
          icon={<PlayCircle size={22} strokeWidth={1.75} />}
        />
        <MetricCard
          label="Completed Attempts"
          value={m?.completed_attempts.value ?? null}
          growthPct={m?.completed_attempts.growth_pct}
          comparisonPeriod={m?.completed_attempts.comparison_period}
          available={m?.completed_attempts.available ?? false}
          unavailableText="Scoring pending"
          loading={summaryLoading}
          accent="blue"
          note={m?.completed_attempts.reason}
          icon={<CheckCircle2 size={22} strokeWidth={1.75} />}
        />
      </section>

      {/* 3. Analytics Row (Activity Chart + Attempt Outcomes) */}
      <div className="pt-analytics-grid">
        <ActivityChart
          data={activity}
          range={range}
          onRangeChange={(next) => setRange(next)}
          loading={activityLoading}
          error={activityError}
        />
        <AttemptOutcomes
          data={outcomes}
          loading={outcomesLoading}
          error={outcomesError}
        />
      </div>

      {/* 4. Bottom Row (Recent Attempts Table + Quick Actions) */}
      <div className="pt-bottom-grid">
        <RecentAttemptsTable
          data={attempts}
          loading={attemptsLoading}
          error={attemptsError}
          search={attemptSearch}
          onSearchChange={(val) => {
            setAttemptSearch(val);
            setAttemptPage(1);
          }}
          statusFilter={attemptStatus}
          onStatusFilterChange={(val) => {
            setAttemptStatus(val);
            setAttemptPage(1);
          }}
          ordering={attemptOrdering}
          onOrderingToggle={() =>
            setAttemptOrdering((prev) =>
              prev === "-last_event_at" ? "last_event_at" : "-last_event_at"
            )
          }
          page={attemptPage}
          onPageChange={setAttemptPage}
        />
        <QuickActions />
      </div>
    </div>
  );
}
