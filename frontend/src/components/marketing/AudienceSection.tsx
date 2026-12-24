import { GraduationCap, Target, UserCheck } from "lucide-react";

const AUDIENCES = [
  {
    icon: GraduationCap,
    title: "Professional Licensure Candidates",
    description:
      "Candidates preparing for structured licensure examinations who need realistic timing, dependable autosave and clear performance feedback.",
  },
  {
    icon: Target,
    title: "Structured Assessment Students",
    description:
      "Learners studying across multi-topic curricula who benefit from organized subject-level and topic-level breakdowns.",
  },
  {
    icon: UserCheck,
    title: "Insight-Driven Test Takers",
    description:
      "Candidates who want more than a single percentage—understanding revisions, flagged reviews and historical progress over time.",
  },
];

export function AudienceSection() {
  return (
    <section id="about" className="ptm-section" aria-label="Who PTLens is for">
      <div className="ptm-container">
        <div style={{ maxWidth: 640, marginBottom: 40 }} className="reveal-block">
          <div className="ptm-kicker">About PTLens</div>
          <h2 className="ptm-h2">Designed for disciplined examination preparation</h2>
          <p className="ptm-lead" style={{ marginTop: 12 }}>
            PTLens focuses on assessment integrity, transparent scoring and actionable diagnostic clarity without unnecessary distraction.
          </p>
        </div>

        <div className="ptm-3col reveal-grid">
          {AUDIENCES.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="ptm-card reveal-item">
                <span className="ptm-icon-box">
                  <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
                </span>
                <h3 className="ptm-h3" style={{ marginBottom: 8 }}>{item.title}</h3>
                <p className="ptm-body">{item.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
