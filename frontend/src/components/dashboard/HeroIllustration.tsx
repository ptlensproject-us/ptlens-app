export function HeroIllustration() {
  return (
    <svg
      width="176"
      height="112"
      viewBox="0 0 176 112"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="d-none d-md-block"
      style={{ flexShrink: 0 }}
    >
      {/* Warm ivory backdrop pill */}
      <rect x="6" y="6" width="164" height="100" rx="18" fill="#FFF3E5" fillOpacity="0.65" />

      {/* Subtle sparkle dots */}
      <circle cx="32" cy="30" r="3" fill="#B99BE9" />
      <circle cx="148" cy="28" r="2.5" fill="#FFA56F" />
      <circle cx="140" cy="84" r="3" fill="#50B87A" fillOpacity="0.7" />
      <circle cx="28" cy="82" r="2" fill="#8548C9" fillOpacity="0.5" />

      {/* Bottom book (green) */}
      <rect x="44" y="78" width="88" height="14" rx="5" fill="#50B87A" />
      <rect x="50" y="81" width="76" height="8" rx="3" fill="#E7F7EE" />
      <rect x="44" y="78" width="12" height="14" rx="4" fill="#128557" />

      {/* Middle book (warm peach) */}
      <rect x="50" y="64" width="78" height="14" rx="5" fill="#FFA56F" />
      <rect x="56" y="67" width="66" height="8" rx="3" fill="#FFF3E5" />
      <rect x="50" y="64" width="11" height="14" rx="4" fill="#E08147" />

      {/* Top book (lavender/purple) */}
      <rect x="56" y="50" width="68" height="14" rx="5" fill="#8548C9" />
      <rect x="62" y="53" width="56" height="8" rx="3" fill="#EEE7FF" />
      <rect x="56" y="50" width="10" height="14" rx="4" fill="#6D35C7" />

      {/* Graduation Cap */}
      <path d="M90 22L120 33L90 44L60 33L90 22Z" fill="#6D35C7" />
      <path d="M72 37.5V45C72 48 80 51 90 51C100 51 108 48 108 45V37.5L90 44L72 37.5Z" fill="#48218B" />
      <line x1="117" y1="34" x2="117" y2="48" stroke="#FFA56F" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="117" cy="49" r="3" fill="#FFA56F" />
    </svg>
  );
}
