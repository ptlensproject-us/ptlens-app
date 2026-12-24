import type { RoleCode } from "../types";

export const ROLE_PRIORITY: RoleCode[] = [
  "ADMINISTRATOR",
  "CONTENT_EDITOR",
  "REVIEWER",
  "SUPPORT",
  "CANDIDATE",
];

export function resolvePrimaryRole(roles?: RoleCode[] | null): RoleCode | null {
  if (!roles || roles.length === 0) return null;
  for (const role of ROLE_PRIORITY) {
    if (roles.includes(role)) return role;
  }
  return null;
}

export function getRoleDisplayLabel(role: RoleCode | null): string {
  switch (role) {
    case "ADMINISTRATOR":
      return "Administrator";
    case "CONTENT_EDITOR":
      return "Content Editor";
    case "REVIEWER":
      return "Reviewer";
    case "SUPPORT":
      return "Support";
    case "CANDIDATE":
      return "Candidate";
    default:
      return "No Role Assigned";
  }
}

export function getDefaultDashboardForRoles(roles?: RoleCode[] | null): string | null {
  const primary = resolvePrimaryRole(roles);
  switch (primary) {
    case "ADMINISTRATOR":
      return "/app/admin/dashboard";
    case "CONTENT_EDITOR":
      return "/app/editor/dashboard";
    case "REVIEWER":
      return "/app/reviewer/dashboard";
    case "SUPPORT":
      return "/app/support/dashboard";
    case "CANDIDATE":
      return "/app";
    default:
      return null;
  }
}

export function isRouteAllowedForRole(pathname: string, role: RoleCode | null): boolean {
  if (!role || !pathname.startsWith("/app")) return false;
  if (role === "ADMINISTRATOR") return true;

  const base = pathname.split("?")[0];
  if (base === "/app/profile" || base === "/app/settings" || base === "/app/overview") {
    return true;
  }

  if (role === "CONTENT_EDITOR") {
    return (
      base.startsWith("/app/editor") ||
      base.startsWith("/app/questions") ||
      base.startsWith("/app/taxonomy") ||
      base.startsWith("/app/assessments")
    );
  }

  if (role === "REVIEWER") {
    return (
      base.startsWith("/app/reviewer") ||
      base.startsWith("/app/questions") ||
      base.startsWith("/app/taxonomy") ||
      base.startsWith("/app/assessments")
    );
  }

  if (role === "SUPPORT") {
    return (
      base.startsWith("/app/support") ||
      base === "/app/admin"
    );
  }

  if (role === "CANDIDATE") {
    return (
      base === "/app" ||
      base.startsWith("/app/history") ||
      base.startsWith("/app/reports") ||
      base.startsWith("/app/products-access") ||
      base.startsWith("/app/payments") ||
      base.startsWith("/app/notifications") ||
      base.startsWith("/app/player") ||
      base.startsWith("/app/assessments") ||
      base.startsWith("/app/events")
    );
  }

  return false;
}
