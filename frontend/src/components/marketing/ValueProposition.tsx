import { Activity, ClipboardCheck, LineChart } from "lucide-react";

const PILLARS = [
  {
    seq: "01",
    icon: ClipboardCheck,
    title: "Structured Assessment",
    description:
      "Assessments are versioned, timed by the server and delivered through a focused interface built for professional licensure preparation.",
  },
  {
    seq: "02",
    icon: Activity,
    title: "Performance Intelligence",
    description:
      "Every answer selection, revision, revisit and flag transition is recorded accurately alongside your final response state.",
  },
  {
    seq: "03",
    icon: LineChart,
    title: "Personalized Diagnostic Insights",
    description:
      "Move past a single percentage with organized subject, topic and configured dimension breakdowns separated clearly from interpretation.",
  },
];

export function ValueProposition() {
  return (
    <section className="ptm-section ptm-section-tight ptm-section-muted" aria-label="Core value proposition">
      <div className="ptm-container">
        <div style={{ maxWidth: 680, marginBottom: 40 }} className="reveal-block">
          <div className="ptm-kicker">Why PTLens</div>
          <h2 className="ptm-h2">
            Built for delivering assessments and understanding what happens inside them
          </h2>
        </div>

        <div className="ptm-3col reveal-grid">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div key={pillar.seq} className="ptm-card reveal-item">
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <span className="ptm-icon-box" style={{ marginBottom: 0 }}>
                    <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
                  </span>
                  <span className="ptm-folio-tag">{pillar.seq}</span>
                </div>
                <h3 className="ptm-h3" style={{ marginBottom: 8 }}>{pillar.title}</h3>
                <p className="ptm-body">{pillar.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
