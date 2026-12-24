export function PTLensLogo({
  compact = false,
  showSubtitle = false,
}: {
  compact?: boolean;
  showSubtitle?: boolean;
}) {
  return (
    <span className="d-inline-flex align-items-center gap-2" style={{ textDecoration: "none", gap: 12 }}>
      <svg
        width="36"
        height="36"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <rect width="36" height="36" rx="10" fill="#EEE7FF" />
        <path
          d="M12 26V10H19.5C22.8137 10 25.5 12.6863 25.5 16C25.5 19.3137 22.8137 22 19.5 22H15.5V26H12Z"
          fill="#6D35C7"
        />
        <circle cx="20" cy="16" r="2.75" fill="#FFA56F" />
      </svg>
      {!compact && (
        <span className="d-flex flex-column" style={{ minWidth: 0 }}>
          <span
            style={{
              fontFamily: "var(--pt-font-sans)",
              fontSize: 19,
              fontWeight: 700,
              lineHeight: "22px",
              color: "var(--pt-text-primary)",
              letterSpacing: "-0.3px",
            }}
          >
            PTLens
          </span>
          {showSubtitle && (
            <span
              style={{
                fontFamily: "var(--pt-font-sans)",
                fontSize: 11,
                fontWeight: 400,
                lineHeight: "14px",
                color: "var(--pt-text-secondary)",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              Assessment &amp; Diagnostic Platform
            </span>
          )}
        </span>
      )}
    </span>
  );
}
