import { Link } from "react-router-dom";
import {
  BarChart3,
  BookOpen,
  PlusCircle,
  Settings,
  Upload,
  Users,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import type { RoleCode } from "../../types";

interface QuickActionConfig {
  label: string;
  to: string;
  icon: typeof PlusCircle;
  tone: "purple" | "amber" | "green" | "blue" | "rose";
  allowedRoles: RoleCode[];
}

const ACTIONS: QuickActionConfig[] = [
  {
    label: "Create Assessment",
    to: "/app/assessments",
    icon: PlusCircle,
    tone: "purple",
    allowedRoles: ["ADMINISTRATOR"],
  },
  {
    label: "Add Questions",
    to: "/app/questions",
    icon: BookOpen,
    tone: "amber",
    allowedRoles: ["ADMINISTRATOR", "CONTENT_EDITOR"],
  },
  {
    label: "Manage Candidates",
    to: "/app/admin",
    icon: Users,
    tone: "green",
    allowedRoles: ["ADMINISTRATOR", "SUPPORT"],
  },
  {
    label: "View Reports",
    to: "/app/results",
    icon: BarChart3,
    tone: "purple",
    allowedRoles: ["ADMINISTRATOR", "CONTENT_EDITOR", "REVIEWER"],
  },
  {
    label: "Import Questions",
    to: "/app/questions",
    icon: Upload,
    tone: "blue",
    allowedRoles: ["ADMINISTRATOR", "CONTENT_EDITOR"],
  },
  {
    label: "Platform Settings",
    to: "/app/settings",
    icon: Settings,
    tone: "rose",
    allowedRoles: ["ADMINISTRATOR", "CONTENT_EDITOR", "REVIEWER", "SUPPORT", "CANDIDATE"],
  },
];

export function QuickActions() {
  const { hasRole } = useAuth();
  const visibleActions = ACTIONS.filter((a) => hasRole(...a.allowedRoles));

  return (
    <section className="pt-card d-flex flex-column" aria-label="Quick Actions">
      <h2 className="pt-section-title" style={{ marginBottom: 18 }}>
        Quick Actions
      </h2>

      <div className="pt-quick-actions-grid">
        {visibleActions.map((action) => {
          const Icon = action.icon;
          return (
            <Link
              key={action.label}
              to={action.to}
              className={`pt-action-tile pt-action-${action.tone}`}
            >
              <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>{action.label}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
