import { Check } from "lucide-react";

const REPORT_LAYERS = [
  {
    seq: "01",
    title: "Measured Results",
    desc: "Exact raw scores, maximum marks, percentages, subject-wise performance and topic-wise breakdowns derived strictly from your responses.",
  },
  {
    seq: "02",
    title: "Configured Diagnostic Findings",
    desc: "Structured strength areas, improvement areas and behavioral summaries generated from approved, versioned configurations.",
  },
  {
    seq: "03",
    title: "Historical Report Snapshots",
    desc: "Completed reports remain linked to the exact assessment version and calculation version so historical results stay reproducible.",
  },
];

export function DiagnosticSection() {
  return (
    <section className="ptm-section ptm-section-muted" aria-label="Reporting and diagnostic insights">
      <div className="ptm-container ptm-diag-grid">
        <div className="reveal-block">
          <div className="ptm-kicker">Diagnostic reporting</div>
          <h2 className="ptm-h2">
            Your Score Tells Part of the Story. Your Insights Go Further.
          </h2>
          <p className="ptm-lead" style={{ marginTop: 14 }}>
            PTLens keeps measured facts strictly separate from diagnostic interpretation—so you can see what you answered, how each topic performed and where to focus your review next.
          </p>

          <ul className="list-unstyled m-0 mt-4 d-flex flex-column gap-2" style={{ fontSize: 14.5, color: "var(--pt-text-primary)" }}>
            {[
              "Overall performance and raw score transparency",
              "Subject-wise and topic-wise category breakdowns",
              "Configured behavioral summaries alongside final responses",
              "Persistent historical report access when released",
            ].map((point) => (
              <li key={point} className="d-flex align-items-start gap-2">
                <Check size={16} strokeWidth={2} style={{ color: "var(--pt-success)", marginTop: 3, flexShrink: 0 }} aria-hidden="true" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="d-flex flex-column gap-3 reveal-grid">
          {REPORT_LAYERS.map((layer) => (
            <div key={layer.seq} className="ptm-card reveal-item" style={{ padding: 22 }}>
              <div className="d-flex align-items-center gap-2 mb-2">
                <span className="ptm-folio-tag">{layer.seq}</span>
                <h3 className="ptm-h3" style={{ fontSize: 16.5 }}>{layer.title}</h3>
              </div>
              <p className="ptm-body">{layer.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
