import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { PTLensLogo } from "../components/PTLensLogo";

const PREVIEW_EVENTS = [
  { seq: "01", type: "QUESTION_VIEWED", detail: "Item Q-402 opened", ts: "10:30:01 UTC", active: false },
  { seq: "02", type: "ANSWER_SELECTED", detail: "Option B selected", ts: "10:30:14 UTC", active: false },
  { seq: "03", type: "ANSWER_CHANGED", detail: "Changed B → D", ts: "10:31:08 UTC", active: true },
  { seq: "04", type: "QUESTION_FLAGGED", detail: "Marked for review", ts: "10:31:12 UTC", active: false },
];

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="pt-auth-shell">
      <aside className="pt-auth-aside" aria-label="Platform overview">
        <div>
          <Link to="/login" style={{ textDecoration: "none" }}>
            <PTLensLogo />
          </Link>
        </div>

        <div style={{ maxWidth: 480 }}>
          <h1 style={{ fontSize: 32, lineHeight: 1.18, marginBottom: 12 }}>
            Assessment telemetry built for licensure preparation
          </h1>
          <p style={{ color: "var(--pt-text-secondary)", fontSize: 15, marginBottom: 28 }}>
            PTLens records immutable, sequence-indexed examination interactions alongside role-scoped editorial and administrative workflows.
          </p>

          <div className="pt-folio-preview" aria-hidden="true">
            <div className="pt-folio-header">
              <span style={{ fontWeight: 500, color: "var(--pt-text-primary)" }}>
                Event capture stream
              </span>
              <span className="pt-mono" style={{ fontSize: 11, color: "var(--pt-text-muted)" }}>
                Append-only · v1
              </span>
            </div>
            {PREVIEW_EVENTS.map((evt) => (
              <div key={evt.seq} className="pt-folio-row">
                <span className={`pt-seq-tag ${evt.active ? "pt-seq-tag-accent" : ""}`}>
                  #{evt.seq}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div
                    className="pt-mono"
                    style={{
                      fontSize: 12,
                      fontWeight: 500,
                      color: evt.active ? "var(--pt-accent-hover)" : "var(--pt-text-primary)",
                    }}
                  >
                    {evt.type}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--pt-text-muted)" }}>{evt.detail}</div>
                </div>
                <span className="pt-mono" style={{ fontSize: 11, color: "var(--pt-text-muted)", whiteSpace: "nowrap" }}>
                  {evt.ts}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div style={{ fontSize: 12, color: "var(--pt-text-muted)" }}>
          PTLens Commercial MVP · Phase 1 Foundation
        </div>
      </aside>

      <main className="pt-auth-main">
        <div className="d-lg-none mb-4">
          <PTLensLogo />
        </div>
        <div className="pt-auth-card pt-fade-in">{children}</div>
      </main>
    </div>
  );
}
