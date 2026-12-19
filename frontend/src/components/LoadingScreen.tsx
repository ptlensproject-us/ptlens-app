import { Loader2 } from "lucide-react";

export function LoadingScreen({ message = "Loading workspace" }: { message?: string }) {
  return (
    <div
      className="d-flex flex-column align-items-center justify-content-center"
      style={{ minHeight: "100vh", backgroundColor: "var(--pt-bg-canvas)", gap: 12 }}
      role="status"
      aria-live="polite"
    >
      <Loader2
        size={22}
        strokeWidth={1.75}
        style={{ color: "var(--pt-accent)", animation: "ptSpin 0.9s linear infinite" }}
        aria-hidden="true"
      />
      <span style={{ fontSize: 14, color: "var(--pt-text-secondary)" }}>{message}</span>
      <style>{`@keyframes ptSpin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
