import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, AlertCircle, Info } from "lucide-react";
import type { AssessmentActivityResponse } from "../../types";
import { EmptyState } from "../ui/EmptyState";
import { Skeleton } from "../ui/Skeleton";

function formatShortDate(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function ActivityChart({
  data,
  range,
  onRangeChange,
  loading,
  error,
}: {
  data: AssessmentActivityResponse | null;
  range: "7d" | "30d" | "90d";
  onRangeChange: (next: "7d" | "30d" | "90d") => void;
  loading: boolean;
  error: string | null;
}) {
  const chartData =
    data?.series.map((pt) => ({
      ...pt,
      label: formatShortDate(pt.date),
    })) || [];

  return (
    <section className="pt-card d-flex flex-column" aria-label="Assessment Activity">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
        <div className="d-flex align-items-center gap-2">
          <h2 className="pt-section-title">Assessment Activity</h2>
          <span
            title="Aggregated server-side from append-only AssessmentEvent records."
            style={{ color: "var(--pt-text-muted)", display: "inline-flex" }}
          >
            <Info size={15} strokeWidth={1.75} aria-hidden="true" />
          </span>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-3">
          <div className="d-flex align-items-center gap-3" style={{ fontSize: 12, color: "var(--pt-text-secondary)" }}>
            <span className="d-inline-flex align-items-center gap-1">
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  backgroundColor: "var(--pt-chart-purple)",
                }}
                aria-hidden="true"
              />
              Attempts
            </span>
            <span
              className="d-inline-flex align-items-center gap-1"
              style={{ opacity: data?.completions_available ? 1 : 0.55 }}
              title={
                data?.completions_available
                  ? "Completed attempts"
                  : "Completions require the attempt submission & scoring module."
              }
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  backgroundColor: "var(--pt-chart-orange)",
                }}
                aria-hidden="true"
              />
              Completions {!data?.completions_available && "(pending)"}
            </span>
          </div>

          <label htmlFor="pt-activity-range" className="visually-hidden">
            Date range
          </label>
          <select
            id="pt-activity-range"
            className="pt-select pt-select-sm"
            value={range}
            onChange={(e) => onRangeChange(e.target.value as "7d" | "30d" | "90d")}
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="py-2">
          <Skeleton height={240} borderRadius={12} />
        </div>
      ) : error ? (
        <EmptyState
          icon={<AlertCircle size={22} />}
          title="Unable to load activity"
          description={error}
        />
      ) : !data || !data.has_activity ? (
        <EmptyState
          icon={<Activity size={22} />}
          title="No attempt activity in this period"
          description={`No assessment telemetry sessions were recorded during the last ${range === "7d" ? "7" : range === "90d" ? "90" : "30"} days.`}
        />
      ) : (
        <div style={{ width: "100%", height: 260 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="ptAttemptsFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#8548C9" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#8548C9" stopOpacity={0.01} />
                </linearGradient>
                <linearGradient id="ptCompletionsFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#FFA56F" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#FFA56F" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#EAE5EF" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "#666477" }}
                axisLine={false}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "#666477" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#FFFFFF",
                  border: "1px solid #EAE5EF",
                  borderRadius: 10,
                  boxShadow: "0 8px 24px rgba(23, 21, 43, 0.08)",
                  fontSize: 12,
                }}
              />
              <Area
                type="monotone"
                dataKey="attempts"
                name="Attempts"
                stroke="#8548C9"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#ptAttemptsFill)"
                activeDot={{ r: 5, fill: "#6D35C7", stroke: "#FFFFFF", strokeWidth: 2 }}
              />
              {data.completions_available && (
                <Area
                  type="monotone"
                  dataKey="completions"
                  name="Completions"
                  stroke="#FFA56F"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#ptCompletionsFill)"
                  activeDot={{ r: 5, fill: "#FFA56F", stroke: "#FFFFFF", strokeWidth: 2 }}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
