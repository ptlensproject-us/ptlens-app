import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { BackToHomeButton } from "../components/BackToHomeButton";
import { PTLensLogo } from "../components/PTLensLogo";

export function AuthLayout({
  children,
  maxWidth = 440,
}: {
  children: ReactNode;
  maxWidth?: number;
}) {
  return (
    <div className="pt-auth-shell">
      <div className="pt-auth-topbar">
        <BackToHomeButton />
      </div>
      <main className="pt-auth-main">
        <div
          className="pt-auth-card pt-fade-in"
          style={{ maxWidth }}
        >
          <div className="pt-auth-brand">
            <Link to="/" style={{ textDecoration: "none" }} aria-label="PTLens Home">
              <PTLensLogo />
            </Link>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
