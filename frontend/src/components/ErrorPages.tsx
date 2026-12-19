import { Link } from "react-router-dom";
import { ShieldAlert, Compass } from "lucide-react";
import { PTLensLogo } from "./PTLensLogo";

export function UnauthorizedPage() {
  return (
    <div
      className="d-flex flex-column align-items-center justify-content-center text-center px-3"
      style={{ minHeight: "100vh", backgroundColor: "var(--pt-bg-canvas)" }}
    >
      <div className="mb-4">
        <PTLensLogo />
      </div>
      <div className="pt-card" style={{ maxWidth: 440, width: "100%" }}>
        <ShieldAlert
          size={28}
          strokeWidth={1.75}
          style={{ color: "var(--pt-danger)", marginBottom: 14 }}
          aria-hidden="true"
        />
        <h1 style={{ fontSize: 22, marginBottom: 8 }}>Access denied</h1>
        <p style={{ fontSize: 14, color: "var(--pt-text-secondary)", marginBottom: 24 }}>
          Your account role does not have permission to view this page. Contact an administrator if you require elevated access.
        </p>
        <Link to="/app" className="pt-btn pt-btn-primary w-100">
          Return to workspace
        </Link>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div
      className="d-flex flex-column align-items-center justify-content-center text-center px-3"
      style={{ minHeight: "100vh", backgroundColor: "var(--pt-bg-canvas)" }}
    >
      <div className="mb-4">
        <PTLensLogo />
      </div>
      <div className="pt-card" style={{ maxWidth: 440, width: "100%" }}>
        <Compass
          size={28}
          strokeWidth={1.75}
          style={{ color: "var(--pt-accent)", marginBottom: 14 }}
          aria-hidden="true"
        />
        <h1 style={{ fontSize: 22, marginBottom: 8 }}>Page not found</h1>
        <p style={{ fontSize: 14, color: "var(--pt-text-secondary)", marginBottom: 24 }}>
          The requested route does not exist or may have moved.
        </p>
        <Link to="/app" className="pt-btn pt-btn-primary w-100">
          Go to workspace
        </Link>
      </div>
    </div>
  );
}
