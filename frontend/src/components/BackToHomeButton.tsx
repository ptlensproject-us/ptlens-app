import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

export function BackToHomeButton() {
  return (
    <Link to="/" className="pt-back-home-btn" aria-label="Back to PTLens homepage">
      <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
      <span>Back to Home</span>
    </Link>
  );
}
