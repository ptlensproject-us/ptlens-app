import { NavLink } from "react-router-dom";
import {
  BarChart2,
  Bell,
  BookOpen,
  ClipboardList,
  CreditCard,
  Download,
  FileEdit,
  FilePlus2,
  FileText,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  Package,
  PlayCircle,
  Send,
  Settings,
  Tags,
  Upload,
  User,
  UserCheck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { PTLensLogo } from "../PTLensLogo";
import type { RoleCode } from "../../types";

interface NavItemConfig {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
  allowedRoles?: RoleCode[];
}

interface NavGroupConfig {
  heading: string;
  items: NavItemConfig[];
}

const NAV_GROUPS: NavGroupConfig[] = [
  {
    heading: "Overview",
    items: [
      {
        label: "Overview",
        to: "/app/admin/dashboard",
        icon: LayoutDashboard,
        allowedRoles: ["ADMINISTRATOR"],
      },
      {
        label: "Overview",
        to: "/app/editor/dashboard",
        icon: LayoutDashboard,
        allowedRoles: ["CONTENT_EDITOR"],
      },
      {
        label: "Overview",
        to: "/app/reviewer/dashboard",
        icon: LayoutDashboard,
        allowedRoles: ["REVIEWER"],
      },
      {
        label: "My Assessments",
        to: "/app",
        icon: LayoutDashboard,
        end: true,
        allowedRoles: ["CANDIDATE"],
      },
      {
        label: "Attempt History",
        to: "/app/history",
        icon: PlayCircle,
        allowedRoles: ["CANDIDATE"],
      },
      {
        label: "Diagnostic Reports",
        to: "/app/reports",
        icon: BarChart2,
        allowedRoles: ["CANDIDATE"],
      },
      {
        label: "Dashboard",
        to: "/app/support/dashboard",
        icon: LayoutDashboard,
        allowedRoles: ["SUPPORT"],
      },
    ],
  },
  {
    heading: "Candidate Support",
    items: [
      {
        label: "Candidate Search",
        to: "/app/support/candidates",
        icon: Users,
        allowedRoles: ["SUPPORT"],
      },
      {
        label: "Payment & Access",
        to: "/app/support/payments",
        icon: CreditCard,
        allowedRoles: ["SUPPORT"],
      },
      {
        label: "Support Requests",
        to: "/app/support/requests",
        icon: LifeBuoy,
        allowedRoles: ["SUPPORT"],
      },
    ],
  },
  {
    heading: "Examination Support",
    items: [
      {
        label: "Assessment Attempts",
        to: "/app/support/attempts",
        icon: PlayCircle,
        allowedRoles: ["SUPPORT"],
      },
      {
        label: "Activity & Events",
        to: "/app/support/activity",
        icon: FileText,
        allowedRoles: ["SUPPORT"],
      },
    ],
  },
  {
    heading: "Candidate Management",
    items: [
      {
        label: "Candidates",
        to: "/app/admin",
        icon: Users,
        end: true,
        allowedRoles: ["ADMINISTRATOR"],
      },
      {
        label: "Onboarding & Consent",
        to: "/app/onboarding-consent",
        icon: UserCheck,
        allowedRoles: ["ADMINISTRATOR"],
      },
    ],
  },
  {
    heading: "Content Management",
    items: [
      {
        label: "Question Bank",
        to: "/app/editor/questions",
        icon: BookOpen,
        end: true,
        allowedRoles: ["CONTENT_EDITOR"],
      },
      {
        label: "Create Question",
        to: "/app/editor/questions/create",
        icon: FilePlus2,
        allowedRoles: ["CONTENT_EDITOR"],
      },
      {
        label: "My Drafts",
        to: "/app/editor/drafts",
        icon: FileEdit,
        allowedRoles: ["CONTENT_EDITOR"],
      },
      {
        label: "Submitted for Review",
        to: "/app/editor/submissions",
        icon: Send,
        allowedRoles: ["CONTENT_EDITOR"],
      },
      {
        label: "Bulk Import",
        to: "/app/editor/import",
        icon: Upload,
        allowedRoles: ["CONTENT_EDITOR"],
      },
      {
        label: "Exports",
        to: "/app/editor/exports",
        icon: Download,
        allowedRoles: ["CONTENT_EDITOR"],
      },
      {
        label: "Taxonomy & Tags",
        to: "/app/editor/taxonomy",
        icon: Tags,
        allowedRoles: ["CONTENT_EDITOR"],
      },
    ],
  },
  {
    heading: "Assessment Management",
    items: [
      {
        label: "Question Bank",
        to: "/app/questions",
        icon: BookOpen,
        allowedRoles: ["ADMINISTRATOR", "REVIEWER"],
      },
      {
        label: "Taxonomy & Tags",
        to: "/app/taxonomy",
        icon: Tags,
        allowedRoles: ["ADMINISTRATOR", "REVIEWER"],
      },
      {
        label: "Assessments",
        to: "/app/editor/assessments",
        icon: ClipboardList,
        allowedRoles: ["CONTENT_EDITOR"],
      },
      {
        label: "Assessments",
        to: "/app/assessments",
        icon: ClipboardList,
        allowedRoles: ["ADMINISTRATOR", "REVIEWER"],
      },
      {
        label: "Attempts",
        to: "/app/attempts",
        icon: PlayCircle,
        allowedRoles: ["ADMINISTRATOR", "REVIEWER"],
      },
      {
        label: "Results & Reports",
        to: "/app/results",
        icon: BarChart2,
        allowedRoles: ["ADMINISTRATOR", "REVIEWER"],
      },
    ],
  },
  {
    heading: "Review Management",
    items: [
      {
        label: "Pending Reviews",
        to: "/app/reviewer/pending-reviews",
        icon: ClipboardList,
        allowedRoles: ["REVIEWER"],
      },
      {
        label: "My Reviews",
        to: "/app/reviewer/my-reviews",
        icon: UserCheck,
        allowedRoles: ["REVIEWER"],
      },
      {
        label: "Review History",
        to: "/app/reviewer/history",
        icon: FileText,
        allowedRoles: ["REVIEWER"],
      },
      {
        label: "Review Queue",
        to: "/app/reviewer/queue",
        icon: BookOpen,
        allowedRoles: ["REVIEWER"],
      },
    ],
  },
  {
    heading: "Account",
    items: [
      {
        label: "My Profile",
        to: "/app/editor/profile",
        icon: User,
        allowedRoles: ["CONTENT_EDITOR"],
      },
      {
        label: "My Profile",
        to: "/app/reviewer/profile",
        icon: User,
        allowedRoles: ["REVIEWER"],
      },
      {
        label: "My Profile",
        to: "/app/support/profile",
        icon: User,
        allowedRoles: ["SUPPORT"],
      },
      {
        label: "My Products & Access",
        to: "/app/products-access",
        icon: Package,
        allowedRoles: ["CANDIDATE"],
      },
      {
        label: "Payment History",
        to: "/app/payments",
        icon: CreditCard,
        allowedRoles: ["CANDIDATE"],
      },
      {
        label: "My Profile",
        to: "/app/profile",
        icon: User,
        allowedRoles: ["CANDIDATE"],
      },
      {
        label: "Notifications",
        to: "/app/notifications",
        icon: Bell,
        allowedRoles: ["CANDIDATE"],
      },
      {
        label: "Settings",
        to: "/app/settings",
        icon: Settings,
        allowedRoles: ["CANDIDATE"],
      },
    ],
  },
  {
    heading: "Commercial",
    items: [
      {
        label: "Products & Access",
        to: "/app/products",
        icon: Package,
        allowedRoles: ["ADMINISTRATOR"],
      },
      {
        label: "Transactions",
        to: "/app/transactions",
        icon: CreditCard,
        allowedRoles: ["ADMINISTRATOR"],
      },
      {
        label: "Entitlements",
        to: "/app/entitlements",
        icon: KeyRound,
        allowedRoles: ["ADMINISTRATOR"],
      },
    ],
  },
  {
    heading: "Platform Operations",
    items: [
      {
        label: "Team & Role Management",
        to: "/app/admin/team-management",
        icon: UserCog,
        allowedRoles: ["ADMINISTRATOR"],
      },
      {
        label: "Audit Logs",
        to: "/app/audit-logs",
        icon: FileText,
        allowedRoles: ["ADMINISTRATOR"],
      },
      {
        label: "Data & Exports",
        to: "/app/data-exports",
        icon: Download,
        allowedRoles: ["ADMINISTRATOR"],
      },
      {
        label: "Support Center",
        to: "/app/support",
        icon: LifeBuoy,
        allowedRoles: ["ADMINISTRATOR"],
      },
      {
        label: "Settings",
        to: "/app/settings",
        icon: Settings,
        allowedRoles: ["ADMINISTRATOR"],
      },
    ],
  },
];

export function AdminSidebar({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { hasRole } = useAuth();

  return (
    <aside
      className={`pt-sidebar ${open ? "open" : ""}`}
      aria-label="Primary Navigation"
    >
      <div className="pt-sidebar-brand">
        <NavLink
          to={
            hasRole("ADMINISTRATOR")
              ? "/app/admin/dashboard"
              : hasRole("CONTENT_EDITOR")
                ? "/app/editor/dashboard"
                : hasRole("REVIEWER")
                  ? "/app/reviewer/dashboard"
                  : hasRole("SUPPORT")
                    ? "/app/support/dashboard"
                    : "/app"
          }
          style={{ textDecoration: "none", minWidth: 0 }}
          onClick={onClose}
        >
          <PTLensLogo showSubtitle />
        </NavLink>
        <button
          type="button"
          className="pt-icon-btn d-lg-none"
          style={{ width: 34, height: 34 }}
          onClick={onClose}
          aria-label="Close navigation menu"
        >
          <X size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      <nav className="pt-sidebar-nav" aria-label="Sidebar sections">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.allowedRoles || hasRole(...item.allowedRoles)
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.heading} className="pt-nav-group">
              <div className="pt-nav-section-label">{group.heading}</div>
              {visibleItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => `pt-nav-link ${isActive ? "active" : ""}`}
                    onClick={onClose}
                  >
                    <Icon size={18} strokeWidth={1.75} style={{ flexShrink: 0 }} aria-hidden="true" />
                    <span className="pt-nav-text">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
