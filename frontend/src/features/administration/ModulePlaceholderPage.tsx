import { Link } from "react-router-dom";
import { ArrowLeft, Construction } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";

export function ModulePlaceholderPage({
  title,
  description,
  phaseNote,
  backTo = "/app/admin/dashboard",
  backLabel = "Back to Overview",
}: {
  title: string;
  description: string;
  phaseNote: string;
  backTo?: string;
  backLabel?: string;
}) {
  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div>
        <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>{title}</h1>
        <p className="pt-caption mt-1 mb-0">{description}</p>
      </div>

      <div className="pt-card">
        <EmptyState
          icon={<Construction size={22} />}
          title={`${title} is not yet configured`}
          description={phaseNote}
          action={
            <Link to={backTo} className="pt-btn pt-btn-secondary pt-btn-sm">
              <ArrowLeft size={14} aria-hidden="true" />
              <span>{backLabel}</span>
            </Link>
          }
        />
      </div>
    </div>
  );
}
