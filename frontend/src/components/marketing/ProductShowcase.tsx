import { useState } from "react";
import { CheckCircle2, Clock, Flag, History } from "lucide-react";

type ShowcaseTab = "dashboard" | "player" | "report" | "history";

const TABS: Array<{ id: ShowcaseTab; label: string }> = [
  { id: "dashboard", label: "Candidate Dashboard" },
  { id: "player", label: "Examination Interface" },
  { id: "report", label: "Performance Report" },
  { id: "history", label: "Assessment History" },
];

export function ProductShowcase() {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>("dashboard");

  return (
    <section id="assessments" className="ptm-section" aria-label="Product experience showcase">
      <div className="ptm-container">
        <div className="d-flex flex-wrap align-items-end justify-content-between gap-4 mb-2 reveal-block">
          <div style={{ maxWidth: 580 }}>
            <div className="ptm-kicker">Product experience</div>
            <h2 className="ptm-h2">Calm, focused interfaces at every stage</h2>
          </div>

          <div className="ptm-tab-list" role="tablist" aria-label="Product preview views">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`ptm-tab ${activeTab === tab.id ? "active" : ""}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="ptm-showcase-frame reveal-block" role="tabpanel">
          <div className="ptm-folio-topbar">
            <span style={{ fontWeight: 500, color: "var(--pt-text-primary)" }}>
              {TABS.find((t) => t.id === activeTab)?.label}
            </span>
            <span className="ptm-mono-num" style={{ color: "var(--pt-text-muted)", fontSize: 11.5 }}>
              Illustrative preview
            </span>
          </div>

          <div style={{ padding: 28, backgroundColor: "var(--pt-background)" }}>
            {activeTab === "dashboard" && (
              <div className="ptm-3col">
                {[
                  { code: "ASM-101", title: "Foundations Practice Set", meta: "40 questions · 60 min", action: "Start Assessment", state: "Available" },
                  { code: "ASM-102", title: "Core Competency Review", meta: "35 questions · 50 min", action: "Resume", state: "In Progress" },
                  { code: "ASM-103", title: "Full-Length Readiness Mock", meta: "80 questions · 120 min", action: "View History", state: "Completed" },
                ].map((item) => (
                  <div key={item.code} className="ptm-card" style={{ padding: 20 }}>
                    <div className="d-flex justify-content-between align-items-center mb-3">
                      <span className="ptm-folio-tag">{item.code}</span>
                      <span
                        className={`pt-pill ${
                          item.state === "Completed"
                            ? "pt-pill-success"
                            : item.state === "In Progress"
                            ? "pt-pill-warning"
                            : "pt-pill-accent"
                        }`}
                        style={{ fontSize: 11 }}
                      >
                        {item.state}
                      </span>
                    </div>
                    <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6 }}>{item.title}</div>
                    <div className="ptm-mono-num" style={{ fontSize: 12, color: "var(--pt-text-secondary)", marginBottom: 16 }}>
                      {item.meta}
                    </div>
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: 500,
                        color: "var(--pt-primary-deep)",
                      }}
                    >
                      {item.action}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "player" && (
              <div className="ptm-folio-body" style={{ padding: 0 }}>
                <div className="ptm-sample-panel" style={{ padding: 22 }}>
                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <span className="ptm-folio-tag">Question 12 / 40</span>
                    <div className="d-flex align-items-center gap-3">
                      <span style={{ fontSize: 12, color: "var(--pt-success)", fontWeight: 500 }}>
                        <CheckCircle2 size={13} className="me-1" aria-hidden="true" />
                        Saved
                      </span>
                      <span className="ptm-mono-num" style={{ fontSize: 12, fontWeight: 500 }}>
                        <Clock size={13} className="me-1" aria-hidden="true" />
                        34:05
                      </span>
                    </div>
                  </div>
                  <p style={{ fontSize: 14.5, fontWeight: 500, color: "var(--pt-text-primary)", marginBottom: 14 }}>
                    When evaluating an answer-change sequence during a timed exam, which record remains preserved for longitudinal analysis?
                  </p>
                  <div className="ptm-sample-option">
                    <span className="ptm-sample-key">A</span>
                    <span>Only the final selected choice</span>
                  </div>
                  <div className="ptm-sample-option selected">
                    <span className="ptm-sample-key">B</span>
                    <span>Final choice plus every timestamped selection event</span>
                  </div>
                  <div className="ptm-sample-option">
                    <span className="ptm-sample-key">C</span>
                    <span>Only questions flagged for review</span>
                  </div>
                </div>
                <div className="ptm-sample-panel" style={{ padding: 22 }}>
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span style={{ fontSize: 13, fontWeight: 600 }}>Navigator</span>
                    <span style={{ fontSize: 12, color: "var(--pt-warning-text)" }}>
                      <Flag size={12} className="me-1" aria-hidden="true" />2 flagged
                    </span>
                  </div>
                  <div className="ptm-mini-palette">
                    {Array.from({ length: 15 }).map((_, i) => (
                      <span
                        key={i}
                        className={`ptm-mini-dot ${
                          i === 11
                            ? "current"
                            : i === 3 || i === 8
                            ? "flagged"
                            : i < 11
                            ? "done"
                            : ""
                        }`}
                      >
                        {i + 1}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === "report" && (
              <div className="ptm-2col">
                <div className="ptm-sample-panel" style={{ padding: 22 }}>
                  <div style={{ fontSize: 12, color: "var(--pt-text-secondary)", marginBottom: 6 }}>
                    Measured results
                  </div>
                  <div className="ptm-mono-num" style={{ fontSize: 32, fontWeight: 600, color: "var(--pt-text-primary)" }}>
                    74.0%
                  </div>
                  <div className="ptm-mono-num" style={{ fontSize: 13, color: "var(--pt-text-secondary)", marginTop: 4 }}>
                    Raw score: 37 / 50 · Illustrative sample
                  </div>
                  <div style={{ marginTop: 18 }}>
                    {[
                      { label: "Domain A", pct: 84, cls: "ptm-bar-fill-green" },
                      { label: "Domain B", pct: 72, cls: "" },
                      { label: "Domain C", pct: 58, cls: "ptm-bar-fill-amber" },
                    ].map((row) => (
                      <div key={row.label} style={{ marginTop: 10 }}>
                        <div className="d-flex justify-content-between" style={{ fontSize: 12.5 }}>
                          <span>{row.label}</span>
                          <span className="ptm-mono-num">{row.pct}%</span>
                        </div>
                        <div className="ptm-bar-track">
                          <div className={`ptm-bar-fill ${row.cls}`} style={{ width: `${row.pct}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="ptm-sample-panel" style={{ padding: 22 }}>
                  <div style={{ fontSize: 12, color: "var(--pt-text-secondary)", marginBottom: 12 }}>
                    Configured diagnostic summary
                  </div>
                  <div className="d-flex flex-column gap-3">
                    <div style={{ padding: 12, borderRadius: 10, backgroundColor: "var(--pt-success-bg)", border: "1px solid var(--pt-success-border)" }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-success-text)" }}>Strength area</div>
                      <div style={{ fontSize: 13, color: "var(--pt-text-primary)", marginTop: 2 }}>
                        Consistent accuracy observed in foundational items.
                      </div>
                    </div>
                    <div style={{ padding: 12, borderRadius: 10, backgroundColor: "var(--pt-warning-bg)", border: "1px solid var(--pt-warning-border)" }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--pt-warning-text)" }}>Improvement area</div>
                      <div style={{ fontSize: 13, color: "var(--pt-text-primary)", marginTop: 2 }}>
                        Review multi-step items where answers were revised before submission.
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "history" && (
              <div className="table-responsive">
                <table className="pt-table" style={{ backgroundColor: "var(--pt-surface)", borderRadius: 12, overflow: "hidden" }}>
                  <thead>
                    <tr>
                      <th>Assessment</th>
                      <th>Attempt</th>
                      <th>Status</th>
                      <th>Report</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { title: "Full-Length Readiness Mock", num: "#1", status: "Submitted", report: "Snapshot available" },
                      { title: "Core Competency Review", num: "#2", status: "In Progress", report: "Available after submit" },
                      { title: "Foundations Practice Set", num: "#1", status: "Submitted", report: "Snapshot available" },
                    ].map((row, idx) => (
                      <tr key={idx}>
                        <td style={{ fontWeight: 500 }}>
                          <History size={14} className="me-2" style={{ color: "var(--pt-text-muted)" }} aria-hidden="true" />
                          {row.title}
                        </td>
                        <td className="ptm-mono-num">{row.num}</td>
                        <td>
                          <span className={`pt-pill ${row.status === "Submitted" ? "pt-pill-success" : "pt-pill-warning"}`}>
                            {row.status}
                          </span>
                        </td>
                        <td style={{ fontSize: 13, color: "var(--pt-text-secondary)" }}>{row.report}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
