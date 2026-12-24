import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

export function CTASection() {
  return (
    <section className="ptm-section" aria-label="Get started with PTLens">
      <div className="ptm-container">
        <div className="ptm-cta-box reveal-block">
          <div className="ptm-kicker">Start today</div>
          <h2 className="ptm-h2" style={{ maxWidth: 620 }}>
            Make Every Assessment a Step Toward Better Preparation.
          </h2>
          <p className="ptm-lead" style={{ marginTop: 14, textAlign: "center" }}>
            Start your PTLens journey and gain a clearer understanding of your assessment performance.
          </p>
          <div className="d-flex flex-wrap justify-content-center gap-3 mt-4">
            <Link to="/register" className="ptm-btn-primary">
              <span>Create Your Account</span>
              <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
            </Link>
            <Link to="/login" className="ptm-btn-secondary">
              Sign In
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
