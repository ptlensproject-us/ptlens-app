import type { ReactNode } from "react";
import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { Skeleton } from "../ui/Skeleton";

export type MetricAccent = "purple" | "amber" | "green" | "rose" | "blue";

export function MetricCard({
  label,
  value,
  icon,
  accent = "purple",
  growthPct,
  comparisonPeriod = "vs. last 30 days",
  available = true,
  unavailableText = "Not yet configured",
  loading = false,
  note,
}: {
  label: string;
  value: number | null;
  icon: ReactNode;
  accent?: MetricAccent;
  growthPct?: number | null;
  comparisonPeriod?: string;
  available?: boolean;
  unavailableText?: string;
  loading?: boolean;
  note?: string;
}) {
  if (loading) {
    return (
      <div className="pt-kpi-card">
        <div className="pt-kpi-top">
          <Skeleton width={44} height={44} borderRadius={12} />
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
            <Skeleton width="75%" height={14} />
            <Skeleton width="55%" height={28} />
          </div>
        </div>
        <Skeleton width="70%" height={12} />
      </div>
    );
  }

  return (
    <div className="pt-kpi-card" title={note}>
      <div className="pt-kpi-top">
        <span className={`pt-kpi-icon pt-kpi-icon-${accent}`} aria-hidden="true">
          {icon}
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            className="pt-card-title"
            style={{ fontSize: 13, lineHeight: "17px", marginBottom: 4 }}
          >
            {label}
          </div>
          {available && value !== null ? (
            <div className="pt-kpi-number">{value.toLocaleString()}</div>
          ) : (
            <div
              style={{
                fontSize: 14,
                fontWeight: 600,
                color: "var(--pt-text-muted)",
                lineHeight: "36px",
              }}
            >
              —
            </div>
          )}
        </div>
      </div>

      <div className="pt-kpi-meta">
        {!available ? (
          <span className="pt-trend-neutral">{unavailableText}</span>
        ) : growthPct !== null && growthPct !== undefined ? (
          <>
            <span
              className={`d-inline-flex align-items-center gap-1 ${
                growthPct >= 0 ? "pt-trend-up" : "pt-trend-down"
              }`}
            >
              {growthPct >= 0 ? (
                <TrendingUp size={13} strokeWidth={2} aria-hidden="true" />
              ) : (
                <TrendingDown size={13} strokeWidth={2} aria-hidden="true" />
              )}
              {growthPct >= 0 ? `+${growthPct}%` : `${growthPct}%`}
            </span>
            <span style={{ color: "var(--pt-text-secondary)" }}>{comparisonPeriod}</span>
          </>
        ) : (
          <span className="d-inline-flex align-items-center gap-1 pt-trend-neutral">
            <Minus size={12} aria-hidden="true" />
            <span>No prior period data</span>
          </span>
        )}
      </div>
    </div>
  );
}
