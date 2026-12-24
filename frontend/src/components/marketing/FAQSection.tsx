import { useState } from "react";
import { ChevronDown } from "lucide-react";

const FAQS = [
  {
    q: "What is PTLens?",
    a: "PTLens is a professional assessment and diagnostic platform built to deliver structured, versioned examinations alongside detailed performance breakdowns and configured diagnostic reports.",
  },
  {
    q: "How does PTLens differ from a traditional practice test?",
    a: "Rather than returning only a final percentage, PTLens records question-level response revisions, review flags and category performance to separate measured results from structured diagnostic observations.",
  },
  {
    q: "How do I access assessments?",
    a: "Create an account, verify your email address and sign in to your dashboard. Any assessments available or entitled to your account will appear directly in your workspace.",
  },
  {
    q: "Can I resume an incomplete assessment?",
    a: "Yes. When an attempt remains in progress within its server-authoritative time window, you can resume directly from your dashboard with saved answers and flags restored.",
  },
  {
    q: "Will my examination answers be saved automatically?",
    a: "Yes. Answers and flag states are saved continuously as you work. If your connection drops temporarily, pending updates are queued locally and synchronized upon reconnection.",
  },
  {
    q: "How can I access my reports?",
    a: "Reports appear in your Attempt History once your attempt is finalized and the assessment's configured release policy makes the report available.",
  },
  {
    q: "Can I view previous assessment reports?",
    a: "Yes. Completed attempts and released report snapshots remain preserved in your personal history tied to the exact assessment version administered.",
  },
  {
    q: "How do I contact support?",
    a: "Authenticated users can manage their account from Settings, and support teams can review account status, assessment availability and attempt telemetry directly inside the platform.",
  },
];

export function FAQSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="ptm-section ptm-section-muted" aria-label="Frequently asked questions">
      <div className="ptm-container">
        <div className="text-center reveal-block" style={{ maxWidth: 620, margin: "0 auto 44px" }}>
          <div className="ptm-kicker">FAQ</div>
          <h2 className="ptm-h2">Common questions answered</h2>
        </div>

        <div className="ptm-faq-list reveal-block">
          {FAQS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q} className="ptm-faq-item">
                <button
                  type="button"
                  className="ptm-faq-trigger"
                  aria-expanded={isOpen}
                  aria-controls={`faq-panel-${idx}`}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    size={18}
                    strokeWidth={1.6}
                    style={{
                      flexShrink: 0,
                      color: "var(--pt-text-secondary)",
                      transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                      transition: "transform 180ms ease-out",
                    }}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <div id={`faq-panel-${idx}`} className="ptm-faq-panel">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
