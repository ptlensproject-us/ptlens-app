import { Link } from "react-router-dom";
import { ArrowDownRight, ArrowRight, CheckCircle2, Clock, Flag, ShieldCheck } from "lucide-react";

export function HeroSection() {
  return (
    <section id="home" className="ptm-hero" aria-label="PTLens Overview">
      <div className="ptm-container ptm-hero-grid">
        {/* Left: Calm Editorial Headline & Actions */}
        <div>
          <div className="ptm-kicker hero-stagger">
            <span className="ptm-folio-tag">PTLens</span>
            <span>Assessment &amp; Diagnostic Platform</span>
          </div>

          <h1 className="ptm-hero-h1 hero-stagger">
            Prepare Smarter. Understand Deeper. Perform Better.
          </h1>

          <p className="ptm-lead hero-stagger" style={{ marginTop: 18 }}>
            Go beyond traditional practice tests with structured assessments, detailed performance insights and personalized diagnostic reports designed to help you understand your preparation.
          </p>

          <div className="ptm-hero-actions hero-stagger">
            <Link to="/register" className="ptm-btn-primary">
              <span>Get Started</span>
              <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
            </Link>
            <a href="#how-it-works" className="ptm-btn-secondary">
              <span>Explore How It Works</span>
              <ArrowDownRight size={16} strokeWidth={1.75} aria-hidden="true" />
            </a>
          </div>

          <div className="ptm-hero-note hero-stagger">
            <span className="ptm-hero-note-item">
              <CheckCircle2 size={15} strokeWidth={1.6} style={{ color: "var(--pt-success)" }} aria-hidden="true" />
              <span>Autosaved examination progress</span>
            </span>
            <span className="ptm-hero-note-item">
              <ShieldCheck size={15} strokeWidth={1.6} style={{ color: "var(--pt-primary)" }} aria-hidden="true" />
              <span>Structured diagnostic reporting</span>
            </span>
          </div>
        </div>

        {/* Right: Authentic Product Preview Folio (Clearly Illustrative Sample) */}
        <div className="ptm-folio hero-visual" aria-label="Illustrative PTLens assessment interface preview">
          <div className="ptm-folio-topbar">
            <div className="d-flex align-items-center gap-2">
              <span className="ptm-folio-tag">01</span>
              <span style={{ fontWeight: 500, color: "var(--pt-text-primary)" }}>
                Licensure Practice Assessment
              </span>
            </div>
            <div className="d-flex align-items-center gap-3">
              <span className="d-inline-flex align-items-center gap-1" style={{ color: "var(--pt-success)", fontWeight: 500 }}>
                <CheckCircle2 size={12} aria-hidden="true" />
                Saved
              </span>
              <span
                className="d-inline-flex align-items-center gap-1 ptm-mono-num"
                style={{
                  padding: "2px 8px",
                  borderRadius: 6,
                  backgroundColor: "var(--pt-primary-light)",
                  color: "var(--pt-primary-deep)",
                  fontWeight: 500,
                }}
              >
                <Clock size={12} aria-hidden="true" />
                42:18
              </span>
            </div>
          </div>

          <div className="ptm-folio-body">
            {/* Examination Item Column */}
            <div className="ptm-sample-panel">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span style={{ fontSize: 11.5, fontWeight: 500, color: "var(--pt-text-secondary)" }}>
                  Question 08 of 20
                </span>
                <span
                  className="d-inline-flex align-items-center gap-1"
                  style={{ fontSize: 11, color: "var(--pt-warning-text)", fontWeight: 500 }}
                >
                  <Flag size={11} aria-hidden="true" />
                  Flagged
                </span>
              </div>

              <p
                style={{
                  fontSize: 13,
                  lineHeight: 1.5,
                  color: "var(--pt-text-primary)",
                  fontWeight: 500,
                  margin: "0 0 10px",
                }}
              >
                Which assessment principle ensures that scores reflect consistent performance across equivalent test versions?
              </p>

              <div className="ptm-sample-option">
                <span className="ptm-sample-key">A</span>
                <span>Response latency</span>
              </div>
              <div className="ptm-sample-option selected">
                <span className="ptm-sample-key">B</span>
                <span>Measurement reliability</span>
              </div>
              <div className="ptm-sample-option">
                <span className="ptm-sample-key">C</span>
                <span>Item randomization</span>
              </div>
              <div className="ptm-sample-option">
                <span className="ptm-sample-key">D</span>
                <span>Visual formatting</span>
              </div>
            </div>

            {/* Navigator & Diagnostic Breakdown Column */}
            <div className="d-flex flex-column gap-3">
              <div className="ptm-sample-panel">
                <div style={{ fontSize: 11.5, fontWeight: 500, color: "var(--pt-text-secondary)" }}>
                  Question navigator
                </div>
                <div className="ptm-mini-palette">
                  <span className="ptm-mini-dot done">1</span>
                  <span className="ptm-mini-dot done">2</span>
                  <span className="ptm-mini-dot done">3</span>
                  <span className="ptm-mini-dot flagged">4</span>
                  <span className="ptm-mini-dot done">5</span>
                  <span className="ptm-mini-dot done">6</span>
                  <span className="ptm-mini-dot done">7</span>
                  <span className="ptm-mini-dot current">8</span>
                  <span className="ptm-mini-dot">9</span>
                  <span className="ptm-mini-dot">10</span>
                </div>
              </div>

              <div className="ptm-sample-panel flex-grow-1">
                <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap mb-2">
                  <span style={{ fontSize: 12, fontWeight: 500, color: "var(--pt-text-secondary)" }}>
                    Diagnostic preview
                  </span>
                  <span
                    className="ptm-mono-num"
                    style={{
                      fontSize: 10.5,
                      color: "var(--pt-text-muted)",
                      padding: "1px 6px",
                      borderRadius: 4,
                      border: "1px solid var(--pt-border)",
                      backgroundColor: "var(--pt-surface)",
                    }}
                  >
                    Sample
                  </span>
                </div>

                <div style={{ marginTop: 10 }}>
                  <div className="d-flex justify-content-between" style={{ fontSize: 12 }}>
                    <span>Foundations</span>
                    <span className="ptm-mono-num" style={{ fontWeight: 500 }}>82%</span>
                  </div>
                  <div className="ptm-bar-track">
                    <div className="ptm-bar-fill ptm-bar-fill-green hero-bar" style={{ width: "82%" }} />
                  </div>
                </div>

                <div style={{ marginTop: 12 }}>
                  <div className="d-flex justify-content-between" style={{ fontSize: 12 }}>
                    <span>Clinical Reasoning</span>
                    <span className="ptm-mono-num" style={{ fontWeight: 500 }}>68%</span>
                  </div>
                  <div className="ptm-bar-track">
                    <div className="ptm-bar-fill hero-bar" style={{ width: "68%" }} />
                  </div>
                </div>

                <div style={{ marginTop: 12 }}>
                  <div className="d-flex justify-content-between" style={{ fontSize: 12 }}>
                    <span>Applied Scenarios</span>
                    <span className="ptm-mono-num" style={{ fontWeight: 500 }}>54%</span>
                  </div>
                  <div className="ptm-bar-track">
                    <div className="ptm-bar-fill ptm-bar-fill-amber hero-bar" style={{ width: "54%" }} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
