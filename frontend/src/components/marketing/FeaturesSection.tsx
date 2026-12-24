import {
  Activity,
  BarChart3,
  ClipboardList,
  FileText,
  History,
  RefreshCw,
} from "lucide-react";

const FEATURES = [
  {
    icon: ClipboardList,
    title: "Comprehensive Assessment Experience",
    description:
      "A structured examination interface featuring clear question navigation, flagging for review and server-authoritative timing.",
  },
  {
    icon: Activity,
    title: "Intelligent Performance Tracking",
    description:
      "Question-level interactions, answer revisions, revisits and flag changes are preserved without overwriting history.",
  },
  {
    icon: BarChart3,
    title: "Detailed Performance Analysis",
    description:
      "Inspect measured performance across configured subjects, topics and multidimensional tag categories.",
  },
  {
    icon: FileText,
    title: "Diagnostic Reports",
    description:
      "Access structured report snapshots that clearly separate measured assessment results from configured diagnostic findings.",
  },
  {
    icon: RefreshCw,
    title: "Reliable Examination Recovery",
    description:
      "Continuous autosave, local pending queues during temporary disconnects and controlled resume protect candidate work.",
  },
  {
    icon: History,
    title: "Historical Assessment Records",
    description:
      "Revisit completed assessment history and previously generated reports tied to the exact assessment version administered.",
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className="ptm-section ptm-section-muted" aria-label="Platform features">
      <div className="ptm-container">
        <div style={{ maxWidth: 640, marginBottom: 44 }} className="reveal-block">
          <div className="ptm-kicker">Platform features</div>
          <h2 className="ptm-h2">Thoughtful engineering for serious preparation</h2>
          <p className="ptm-lead" style={{ marginTop: 12 }}>
            Every capability focuses on assessment accuracy, data integrity and giving candidates clear visibility into their performance.
          </p>
        </div>

        <div className="ptm-3col reveal-grid">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <article key={feature.title} className="ptm-card reveal-item">
                <span className="ptm-icon-box">
                  <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
                </span>
                <h3 className="ptm-h3" style={{ marginBottom: 8 }}>{feature.title}</h3>
                <p className="ptm-body">{feature.description}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
