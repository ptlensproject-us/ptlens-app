# PTLens Homepage — Full-Width Layout & GSAP/Lenis Audit

**Date:** 2026-12-23

## Root Causes Identified
1. **Constrained Container Width:** `.ptm-container` was capped at `max-width: 1200px`, producing oversized side margins on `1440px+` and `1920px` desktops.
2. **Hero Imbalance & Diagnostic Label Crowding:** The hero used a `0.92fr / 1.08fr` grid and `"Diagnostic preview"` touched `"Illustrative"` inside the narrow card header.
3. **Blank Band Below Hero:** `.ptm-section` had `96px` top padding combined with `ScrollTrigger` `start: "top 86%"` hiding `.reveal-block` content at `opacity: 0` while entering the bottom edge of the viewport.
4. **Navbar Hash Desync:** Direct URLs like `/#how-it-works` left `Home` underlined because `Navbar.tsx` did not listen to `window.location.hash` / `hashchange` / `popstate`.

## Fixes Implemented
- **`src/styles/marketing.css`:**
  - Added `--page-gutter: clamp(20px, 4.5vw, 76px)` and `--content-max-width: 1500px`.
  - Updated `.ptm-container` to use `max-width: var(--content-max-width); padding-inline: var(--page-gutter);` (~90–94% viewport utilization across desktop/laptop/tablet).
  - Updated `.ptm-hero-grid` to `0.46fr / 0.54fr` with fluid `clamp()` typography and spacing.
  - Tightened section vertical rhythm with `clamp(56px, 5.5vw, 84px)` / `clamp(44px, 4.5vw, 64px)`.
- **`src/components/marketing/HeroSection.tsx`:** Fixed diagnostic preview header spacing (`gap-2 flex-wrap`, bordered `Sample` badge) and added `.hero-bar` targets for smooth `scaleX` bar reveals.
- **`src/components/marketing/Navbar.tsx`:** Added `hashchange` & `popstate` sync so direct hash URLs and browser back/forward navigation keep active underline indicators accurate.
- **`src/pages/HomePage.tsx`:**
  - Upgraded to `gsap.matchMedia()` separating desktop (`>= 1024px`) timeline + ScrollTrigger reveals (`start: "top 96%"`, eliminating blank bands) from tablet/mobile minimal entrance and reduced-motion static rendering.
  - Added smooth `scaleX` transform reveal for hero diagnostic bars.
  - Preserved single Lenis instance synchronized with `ScrollTrigger.update` via `gsap.ticker`.
