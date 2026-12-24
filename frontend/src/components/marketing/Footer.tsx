import { Link } from "react-router-dom";
import { PTLensLogo } from "../PTLensLogo";

export function Footer() {
  return (
    <footer id="contact" className="ptm-footer">
      <div className="ptm-container">
        <div className="ptm-footer-grid">
          <div>
            <PTLensLogo showSubtitle />
            <p className="ptm-body" style={{ marginTop: 14, maxWidth: 320, fontSize: 14 }}>
              Structured licensure assessments, accurate performance tracking and clear diagnostic reporting built for focused preparation.
            </p>
          </div>

          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--pt-text-primary)", marginBottom: 10 }}>
              Platform
            </div>
            <a href="#home" className="ptm-footer-link">Home</a>
            <a href="#how-it-works" className="ptm-footer-link">How It Works</a>
            <a href="#features" className="ptm-footer-link">Features</a>
            <a href="#assessments" className="ptm-footer-link">Assessments</a>
          </div>

          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--pt-text-primary)", marginBottom: 10 }}>
              Company
            </div>
            <a href="#about" className="ptm-footer-link">About</a>
            <a href="#faq" className="ptm-footer-link">FAQ</a>
            <Link to="/login" className="ptm-footer-link">Sign In</Link>
            <Link to="/register" className="ptm-footer-link">Register</Link>
          </div>

          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--pt-text-primary)", marginBottom: 10 }}>
              Legal
            </div>
            <Link to="/register" className="ptm-footer-link">Privacy Policy</Link>
            <Link to="/register" className="ptm-footer-link">Terms of Service</Link>
          </div>
        </div>

        <div
          style={{
            borderTop: "1px solid var(--pt-border)",
            marginTop: 40,
            paddingTop: 20,
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            fontSize: 13,
            color: "var(--pt-text-secondary)",
          }}
        >
          <span>© {new Date().getFullYear()} PTLens. All rights reserved.</span>
          <span>Assessment &amp; Diagnostic Platform</span>
        </div>
      </div>
    </footer>
  );
}
