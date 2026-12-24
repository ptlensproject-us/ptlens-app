import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { useLenis } from "../hooks/useLenis";
import { AudienceSection } from "../components/marketing/AudienceSection";
import { CTASection } from "../components/marketing/CTASection";
import { DiagnosticSection } from "../components/marketing/DiagnosticSection";
import { FAQSection } from "../components/marketing/FAQSection";
import { FeaturesSection } from "../components/marketing/FeaturesSection";
import { Footer } from "../components/marketing/Footer";
import { HeroSection } from "../components/marketing/HeroSection";
import { HowItWorks } from "../components/marketing/HowItWorks";
import { Navbar } from "../components/marketing/Navbar";
import { ProductShowcase } from "../components/marketing/ProductShowcase";
import { ValueProposition } from "../components/marketing/ValueProposition";
import "../styles/marketing.css";

gsap.registerPlugin(ScrollTrigger, useGSAP);

export function HomePage() {
  const containerRef = useRef<HTMLDivElement>(null);
  useLenis();

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      // Desktop: full refined editorial motion
      mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
        const tl = gsap.timeline({ defaults: { ease: "power2.out" } });
        tl.from(".hero-stagger", {
          y: 16,
          opacity: 0,
          duration: 0.55,
          stagger: 0.07,
          clearProps: "transform,opacity",
        })
          .from(
            ".hero-visual",
            {
              y: 20,
              scale: 0.985,
              opacity: 0,
              duration: 0.65,
              clearProps: "transform,opacity",
            },
            "-=0.38"
          )
          .from(
            ".hero-bar",
            {
              scaleX: 0,
              transformOrigin: "left center",
              duration: 0.65,
              stagger: 0.08,
              clearProps: "transform",
            },
            "-=0.3"
          );

        gsap.utils.toArray<HTMLElement>(".reveal-block").forEach((block) => {
          gsap.from(block, {
            y: 16,
            opacity: 0,
            duration: 0.55,
            ease: "power2.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: block,
              start: "top 96%",
              once: true,
            },
          });
        });

        gsap.utils.toArray<HTMLElement>(".reveal-grid").forEach((grid) => {
          const items = grid.querySelectorAll(".reveal-item");
          if (!items.length) return;
          gsap.from(items, {
            y: 16,
            opacity: 0,
            duration: 0.5,
            stagger: 0.06,
            ease: "power2.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: grid,
              start: "top 96%",
              once: true,
            },
          });
        });
      });

      // Tablet & Mobile: minimal, fast entrance with zero blank-band risk
      mm.add("(max-width: 1023px) and (prefers-reduced-motion: no-preference)", () => {
        gsap.from(".hero-stagger, .hero-visual", {
          y: 12,
          opacity: 0,
          duration: 0.45,
          stagger: 0.05,
          ease: "power2.out",
          clearProps: "transform,opacity",
        });
      });

      return () => mm.revert();
    },
    { scope: containerRef }
  );

  return (
    <div ref={containerRef} className="ptm-root">
      <Navbar />
      <main>
        <HeroSection />
        <ValueProposition />
        <HowItWorks />
        <FeaturesSection />
        <ProductShowcase />
        <DiagnosticSection />
        <AudienceSection />
        <FAQSection />
        <CTASection />
      </main>
      <Footer />
    </div>
  );
}
