import { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { AdminHeader } from "../components/navigation/AdminHeader";
import { AdminSidebar } from "../components/navigation/AdminSidebar";

function resolveHeaderTitle(pathname: string): string {
  if (pathname.startsWith("/app/reports")) return "Diagnostic Reports";
  if (pathname.startsWith("/app/products-access")) return "My Products & Access";
  if (pathname.startsWith("/app/payments")) return "Payment History";
  if (pathname.startsWith("/app/notifications")) return "Notifications";
  if (pathname.startsWith("/app/history")) return "Attempt History";
  if (pathname.startsWith("/app/support/dashboard")) return "Support Dashboard";
  if (pathname.startsWith("/app/support/candidates/")) return "Candidate Support Profile";
  if (pathname.startsWith("/app/support/candidates")) return "Candidate Search";
  if (pathname.startsWith("/app/support/payments")) return "Payment & Access";
  if (pathname.startsWith("/app/support/attempts/")) return "Attempt Diagnostic";
  if (pathname.startsWith("/app/support/attempts")) return "Assessment Attempts";
  if (pathname.startsWith("/app/support/activity")) return "Activity & Events";
  if (pathname.startsWith("/app/support/requests")) return "Support Requests";
  if (pathname.startsWith("/app/support/profile")) return "My Profile";
  if (pathname.startsWith("/app/reviewer/dashboard")) return "Reviewer Dashboard";
  if (pathname.startsWith("/app/reviewer/pending-reviews")) return "Pending Reviews";
  if (pathname.startsWith("/app/reviewer/reviews/")) return "Question Review";
  if (pathname.startsWith("/app/reviewer/my-reviews")) return "My Reviews";
  if (pathname.startsWith("/app/reviewer/history")) return "Review History";
  if (pathname.startsWith("/app/reviewer/queue")) return "Review Queue";
  if (pathname.startsWith("/app/reviewer/profile")) return "My Profile";
  if (pathname.startsWith("/app/admin/dashboard")) return "Admin Dashboard";
  if (pathname.startsWith("/app/editor/dashboard")) return "Content Editor Dashboard";
  if (pathname.startsWith("/app/editor/questions/create")) return "Create Question";
  if (pathname.startsWith("/app/editor/questions/")) return "Question Editor";
  if (pathname.startsWith("/app/editor/questions")) return "Question Bank";
  if (pathname.startsWith("/app/editor/drafts")) return "My Drafts";
  if (pathname.startsWith("/app/editor/submissions")) return "Submitted for Review";
  if (pathname.startsWith("/app/editor/import")) return "Bulk Import";
  if (pathname.startsWith("/app/editor/exports")) return "Exports";
  if (pathname.startsWith("/app/editor/taxonomy")) return "Taxonomy & Tags";
  if (pathname.startsWith("/app/editor/assessments")) return "Assessments";
  if (pathname.startsWith("/app/editor/profile")) return "My Profile";
  if (pathname.startsWith("/app/admin/team-management")) return "Team & Role Management";
  if (pathname.startsWith("/app/questions")) return "Question Bank";
  if (pathname.startsWith("/app/taxonomy")) return "Taxonomy & Tags";
  if (pathname.startsWith("/app/assessments")) return "Assessments";
  if (pathname.startsWith("/app/attempts")) return "Attempts";
  if (pathname.startsWith("/app/results")) return "Results & Reports";
  if (pathname.startsWith("/app/audit-logs")) return "Audit Logs";
  if (pathname.startsWith("/app/onboarding-consent")) return "Onboarding & Consent";
  if (pathname.startsWith("/app/products")) return "Products & Access";
  if (pathname.startsWith("/app/transactions")) return "Transactions";
  if (pathname.startsWith("/app/entitlements")) return "Entitlements";
  if (pathname.startsWith("/app/data-exports")) return "Data & Exports";
  if (pathname.startsWith("/app/support")) return "Support Center";
  if (pathname.startsWith("/app/settings")) return "Settings";
  if (pathname.startsWith("/app/admin")) return "Candidates";
  if (pathname.startsWith("/app/profile")) return "Account Profile";
  if (pathname.startsWith("/app/events")) return "Event Capture";
  return "Overview";
}

export function AppLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { pathname } = useLocation();
  const title = resolveHeaderTitle(pathname);

  return (
    <div className="pt-app-shell">
      {drawerOpen && (
        <div
          className="pt-sidebar-backdrop d-lg-none"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      <AdminSidebar open={drawerOpen} onClose={() => setDrawerOpen(false)} />

      <div className="pt-main-column">
        <AdminHeader title={title} onOpenSidebar={() => setDrawerOpen(true)} />
        <main className="pt-content pt-fade-in">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export { AppLayout as AdminLayout };
