import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { PTLensLogo } from "../PTLensLogo";

const NAV_ITEMS = [
  { id: "home", label: "Home", href: "#home" },
  { id: "how-it-works", label: "How It Works", href: "#how-it-works" },
  { id: "features", label: "Features", href: "#features" },
  { id: "assessments", label: "Assessments", href: "#assessments" },
  { id: "about", label: "About Us", href: "#about" },
];

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeId, setActiveId] = useState("home");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash.replace("#", "");
      if (hash && NAV_ITEMS.some((i) => i.id === hash)) {
        setActiveId(hash);
      } else if (!hash && window.scrollY < 160) {
        setActiveId("home");
      }
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    window.addEventListener("popstate", syncFromHash);
    return () => {
      window.removeEventListener("hashchange", syncFromHash);
      window.removeEventListener("popstate", syncFromHash);
    };
  }, []);

  useEffect(() => {
    const sectionIds = NAV_ITEMS.map((item) => item.id);
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (elements.length === 0 || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-20% 0px -55% 0px", threshold: [0.05, 0.25, 0.5] }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <header className={`ptm-nav ${scrolled ? "scrolled" : ""}`}>
        <div className="ptm-container ptm-nav-inner">
          <a href="#home" style={{ textDecoration: "none" }} aria-label="PTLens Home">
            <PTLensLogo />
          </a>

          <nav className="ptm-nav-links" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={item.href}
                className={`ptm-nav-link ${activeId === item.id ? "active" : ""}`}
                onClick={() => setActiveId(item.id)}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="ptm-nav-actions">
            <Link to="/login" className="ptm-nav-signin">
              Sign In
            </Link>
            <Link to="/register" className="ptm-btn-primary ptm-btn-sm">
              Get Started
            </Link>
          </div>

          <button
            type="button"
            className="ptm-mobile-menu-btn"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X size={18} strokeWidth={1.75} /> : <Menu size={18} strokeWidth={1.75} />}
          </button>
        </div>
      </header>

      {mobileOpen && (
        <nav className="ptm-mobile-drawer d-lg-none" aria-label="Mobile navigation">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.id}
              href={item.href}
              className={`ptm-nav-link ${activeId === item.id ? "active" : ""}`}
              onClick={() => {
                setActiveId(item.id);
                setMobileOpen(false);
              }}
            >
              {item.label}
            </a>
          ))}
          <div
            style={{
              borderTop: "1px solid var(--pt-border)",
              marginTop: 8,
              paddingTop: 12,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <Link
              to="/login"
              className="ptm-btn-secondary w-100"
              onClick={() => setMobileOpen(false)}
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="ptm-btn-primary w-100"
              onClick={() => setMobileOpen(false)}
            >
              Get Started
            </Link>
          </div>
        </nav>
      )}
    </>
  );
}
