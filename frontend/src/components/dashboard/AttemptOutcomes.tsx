import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { AlertCircle, PieChart as PieIcon } from "lucide-react";
import type { AttemptOutcomesResponse } from "../../types";
import { EmptyState } from "../ui/EmptyState";
import { Skeleton } from "../ui/Skeleton";

export function AttemptOutcomes({
  data,
  loading,
  error,
}: {
  data: AttemptOutcomesResponse | null;
  loading: boolean;
  error: string | null;
}) {
  return (
    <section className="pt-card d-flex flex-column" aria-label="Attempt Outcomes">
      <div className="d-flex align-items-center justify-content-between mb-3">
        <h2 className="pt-section-title">Attempt Outcomes</h2>
      </div>

      {loading ? (
        <div className="d-flex align-items-center justify-content-center py-4">
          <Skeleton width={170} height={170} borderRadius={999} />
        </div>
      ) : error ? (
        <EmptyState
          icon={<AlertCircle size={22} />}
          title="Outcomes unavailable"
          description={error}
        />
      ) : !data || !data.available || data.distribution.length === 0 ? (
        <div className="d-flex flex-column align-items-center justify-content-center flex-grow-1">
          <EmptyState
            icon={<PieIcon size={22} />}
            title="Scoring not yet configured"
            description={
              data?.reason ||
              "Outcome distributions will appear automatically once server-side scoring and diagnostic thresholds are enabled."
            }
          />
          <span className="pt-pill pt-pill-accent" style={{ fontSize: 11 }}>
            No synthetic thresholds applied
          </span>
        </div>
      ) : (
        <div className="d-flex flex-column flex-sm-row align-items-center justify-content-between gap-4 flex-grow-1">
          <div style={{ width: 180, height: 180, position: "relative", flexShrink: 0 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.distribution}
                  dataKey="percentage"
                  nameKey="label"
                  innerRadius={58}
                  outerRadius={80}
                  paddingAngle={2}
                >
                  {data.distribution.map((entry) => (
                    <Cell key={entry.label} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(val) => (val !== undefined ? `${val}%` : "")} />
              </PieChart>
            </ResponsiveContainer>
            <div
              className="d-flex flex-column align-items-center justify-content-center"
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
              }}
            >
              <span className="pt-kpi-number" style={{ fontSize: 24, lineHeight: "28px" }}>
                {(data.total_completed ?? 0).toLocaleString()}
              </span>
              <span className="pt-caption">Completed</span>
            </div>
          </div>

          <ul className="list-unstyled m-0 d-flex flex-column gap-3" style={{ flex: 1, minWidth: 0 }}>
            {data.distribution.map((item) => (
              <li
                key={item.label}
                className="d-flex align-items-center justify-content-between gap-2"
                style={{ fontSize: 13 }}
              >
                <span className="d-inline-flex align-items-center gap-2" style={{ color: "var(--pt-text-primary)" }}>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      backgroundColor: item.color,
                      flexShrink: 0,
                    }}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </span>
                <span className="pt-tabular" style={{ fontWeight: 600 }}>
                  {item.percentage}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
