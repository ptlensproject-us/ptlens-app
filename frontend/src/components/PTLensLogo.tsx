export function PTLensLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="d-inline-flex align-items-center gap-2" style={{ textDecoration: "none" }}>
      <svg
        width="26"
        height="26"
        viewBox="0 0 26 26"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect
          x="1"
          y="1"
          width="24"
          height="24"
          rx="6"
          fill="#0369A1"
        />
        <circle cx="13" cy="13" r="6" stroke="#FFFFFF" strokeWidth="1.75" />
        <circle cx="13" cy="13" r="2" fill="#FFFFFF" />
      </svg>
      {!compact && (
        <span
          style={{
            fontFamily: "var(--pt-font-display)",
            fontSize: 18,
            fontWeight: 600,
            color: "var(--pt-text-primary)",
            letterSpacing: "-0.025em",
          }}
        >
          PTLens
        </span>
      )}
    </span>
  );
}
