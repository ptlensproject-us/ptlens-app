const STEPS = [
  {
    num: "01",
    title: "Create Your Account",
    description:
      "Register with your email, review and accept consent policies, verify your account and complete candidate onboarding.",
  },
  {
    num: "02",
    title: "Access Your Assessment",
    description:
      "Open your dashboard to inspect available assessments, configured time limits, question counts and attempt allowances.",
  },
  {
    num: "03",
    title: "Complete Your Examination",
    description:
      "Answer questions inside a distraction-free player with continuous answer saving, flagging and controlled resume on interruption.",
  },
  {
    num: "04",
    title: "Understand Your Performance",
    description:
      "Review available scores, category breakdowns and configured diagnostic reports from your personal attempt history.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="ptm-section" aria-label="How PTLens works">
      <div className="ptm-container">
        <div style={{ maxWidth: 620, marginBottom: 44 }} className="reveal-block">
          <div className="ptm-kicker">How it works</div>
          <h2 className="ptm-h2">Four clear steps from registration to insight</h2>
          <p className="ptm-lead" style={{ marginTop: 12 }}>
            A predictable candidate workflow designed around reliability, clarity and traceable examination records.
          </p>
        </div>

        <div className="ptm-4col reveal-grid">
          {STEPS.map((step) => (
            <div key={step.num} className="ptm-step-card reveal-item">
              <div className="d-flex align-items-center gap-2 mb-3">
                <span className="ptm-folio-tag">{step.num}</span>
                <div style={{ height: 1, flex: 1, backgroundColor: "var(--pt-border)" }} aria-hidden="true" />
              </div>
              <h3 className="ptm-h3" style={{ marginBottom: 8 }}>{step.title}</h3>
              <p className="ptm-body">{step.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
