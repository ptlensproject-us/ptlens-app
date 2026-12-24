import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { NotFoundPage, UnauthorizedPage } from "../components/ErrorPages";
import { LoadingScreen } from "../components/LoadingScreen";
import { useAuth } from "../app/AuthContext";
import { getDefaultDashboardForRoles, resolvePrimaryRole } from "../utils/roleRouting";
import { ModulePlaceholderPage } from "../features/administration/ModulePlaceholderPage";
import { ForgotPasswordPage } from "../features/authentication/ForgotPasswordPage";
import { LoginPage } from "../features/authentication/LoginPage";
import { RegisterPage } from "../features/authentication/RegisterPage";
import { ResetPasswordPage } from "../features/authentication/ResetPasswordPage";
import { VerifyEmailPage } from "../features/authentication/VerifyEmailPage";
import { AppLayout } from "../layouts/AppLayout";
import { ProtectedRoute } from "./ProtectedRoute";

const HomePage = lazy(() =>
  import("../pages/HomePage").then((m) => ({
    default: m.HomePage,
  }))
);
const AdminDashboardPage = lazy(() =>
  import("../features/administration/AdminDashboardPage").then((m) => ({
    default: m.AdminDashboardPage,
  }))
);
const ContentEditorDashboardPage = lazy(() =>
  import("../features/content/ContentEditorDashboardPage").then((m) => ({
    default: m.ContentEditorDashboardPage,
  }))
);
const EditorQuestionBankPage = lazy(() =>
  import("../features/editor/EditorQuestionBankPage").then((m) => ({
    default: m.EditorQuestionBankPage,
  }))
);
const EditorQuestionFormPage = lazy(() =>
  import("../features/editor/EditorQuestionFormPage").then((m) => ({
    default: m.EditorQuestionFormPage,
  }))
);
const EditorDraftsPage = lazy(() =>
  import("../features/editor/EditorDraftsPage").then((m) => ({
    default: m.EditorDraftsPage,
  }))
);
const EditorSubmissionsPage = lazy(() =>
  import("../features/editor/EditorSubmissionsPage").then((m) => ({
    default: m.EditorSubmissionsPage,
  }))
);
const EditorImportPage = lazy(() =>
  import("../features/editor/EditorImportPage").then((m) => ({
    default: m.EditorImportPage,
  }))
);
const EditorExportsPage = lazy(() =>
  import("../features/editor/EditorExportsPage").then((m) => ({
    default: m.EditorExportsPage,
  }))
);
const ReviewerDashboardPage = lazy(() =>
  import("../features/reviewer/ReviewerDashboardPage").then((m) => ({
    default: m.ReviewerDashboardPage,
  }))
);
const ReviewerPendingPage = lazy(() =>
  import("../features/reviewer/ReviewerPendingPage").then((m) => ({
    default: m.ReviewerPendingPage,
  }))
);
const ReviewerWorkspacePage = lazy(() =>
  import("../features/reviewer/ReviewerWorkspacePage").then((m) => ({
    default: m.ReviewerWorkspacePage,
  }))
);
const ReviewerMyReviewsPage = lazy(() =>
  import("../features/reviewer/ReviewerMyReviewsPage").then((m) => ({
    default: m.ReviewerMyReviewsPage,
  }))
);
const ReviewerHistoryPage = lazy(() =>
  import("../features/reviewer/ReviewerHistoryPage").then((m) => ({
    default: m.ReviewerHistoryPage,
  }))
);
const ReviewerQueuePage = lazy(() =>
  import("../features/reviewer/ReviewerQueuePage").then((m) => ({
    default: m.ReviewerQueuePage,
  }))
);
const SupportDashboardPage = lazy(() =>
  import("../features/support/SupportDashboardPage").then((m) => ({
    default: m.SupportDashboardPage,
  }))
);
const SupportCandidatesPage = lazy(() =>
  import("../features/support/SupportCandidatesPage").then((m) => ({
    default: m.SupportCandidatesPage,
  }))
);
const SupportCandidateDetailPage = lazy(() =>
  import("../features/support/SupportCandidateDetailPage").then((m) => ({
    default: m.SupportCandidateDetailPage,
  }))
);
const SupportPaymentsPage = lazy(() =>
  import("../features/support/SupportPaymentsPage").then((m) => ({
    default: m.SupportPaymentsPage,
  }))
);
const SupportAttemptsPage = lazy(() =>
  import("../features/support/SupportAttemptsPage").then((m) => ({
    default: m.SupportAttemptsPage,
  }))
);
const SupportAttemptDetailPage = lazy(() =>
  import("../features/support/SupportAttemptDetailPage").then((m) => ({
    default: m.SupportAttemptDetailPage,
  }))
);
const SupportActivityPage = lazy(() =>
  import("../features/support/SupportActivityPage").then((m) => ({
    default: m.SupportActivityPage,
  }))
);
const SupportRequestsPage = lazy(() =>
  import("../features/support/SupportRequestsPage").then((m) => ({
    default: m.SupportRequestsPage,
  }))
);
const AdminBoundaryPage = lazy(() =>
  import("../features/administration/AdminBoundaryPage").then((m) => ({
    default: m.AdminBoundaryPage,
  }))
);
const TeamManagementPage = lazy(() =>
  import("../features/administration/TeamManagementPage").then((m) => ({
    default: m.TeamManagementPage,
  }))
);
const AuditLogsPage = lazy(() =>
  import("../features/administration/AuditLogsPage").then((m) => ({
    default: m.AuditLogsPage,
  }))
);
const ScoringDashboardPage = lazy(() =>
  import("../features/administration/ScoringDashboardPage").then((m) => ({
    default: m.ScoringDashboardPage,
  }))
);
const QuestionBankPage = lazy(() =>
  import("../features/content/QuestionBankPage").then((m) => ({
    default: m.QuestionBankPage,
  }))
);
const TaxonomyPage = lazy(() =>
  import("../features/content/TaxonomyPage").then((m) => ({
    default: m.TaxonomyPage,
  }))
);
const AssessmentsPage = lazy(() =>
  import("../features/content/AssessmentsPage").then((m) => ({
    default: m.AssessmentsPage,
  }))
);
const EventCapturePage = lazy(() =>
  import("../features/profile/EventCapturePage").then((m) => ({
    default: m.EventCapturePage,
  }))
);
const OverviewPage = lazy(() =>
  import("../features/profile/OverviewPage").then((m) => ({
    default: m.OverviewPage,
  }))
);
const ProfilePage = lazy(() =>
  import("../features/profile/ProfilePage").then((m) => ({
    default: m.ProfilePage,
  }))
);
const CandidateDashboardPage = lazy(() =>
  import("../features/candidate/CandidateDashboardPage").then((m) => ({
    default: m.CandidateDashboardPage,
  }))
);
const AssessmentInstructionsPage = lazy(() =>
  import("../features/candidate/AssessmentInstructionsPage").then((m) => ({
    default: m.AssessmentInstructionsPage,
  }))
);
const AssessmentPlayerPage = lazy(() =>
  import("../features/candidate/AssessmentPlayerPage").then((m) => ({
    default: m.AssessmentPlayerPage,
  }))
);
const AttemptHistoryPage = lazy(() =>
  import("../features/candidate/AttemptHistoryPage").then((m) => ({
    default: m.AttemptHistoryPage,
  }))
);
const CandidateReportsPage = lazy(() =>
  import("../features/candidate/CandidateReportsPage").then((m) => ({
    default: m.CandidateReportsPage,
  }))
);
const CandidateProductsAccessPage = lazy(() =>
  import("../features/candidate/CandidateProductsAccessPage").then((m) => ({
    default: m.CandidateProductsAccessPage,
  }))
);
const CandidatePaymentHistoryPage = lazy(() =>
  import("../features/candidate/CandidatePaymentHistoryPage").then((m) => ({
    default: m.CandidatePaymentHistoryPage,
  }))
);
const CandidateNotificationsPage = lazy(() =>
  import("../features/candidate/CandidateNotificationsPage").then((m) => ({
    default: m.CandidateNotificationsPage,
  }))
);
const ProductsPage = lazy(() =>
  import("../features/commerce/ProductsPage").then((m) => ({
    default: m.ProductsPage,
  }))
);
const TransactionsPage = lazy(() =>
  import("../features/commerce/TransactionsPage").then((m) => ({
    default: m.TransactionsPage,
  }))
);
const EntitlementsPage = lazy(() =>
  import("../features/commerce/EntitlementsPage").then((m) => ({
    default: m.EntitlementsPage,
  }))
);
const DataExportsPage = lazy(() =>
  import("../features/commerce/DataExportsPage").then((m) => ({
    default: m.DataExportsPage,
  }))
);
const SupportCenterPage = lazy(() =>
  import("../features/commerce/SupportCenterPage").then((m) => ({
    default: m.SupportCenterPage,
  }))
);

function LazyWrap({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<LoadingScreen message="Loading module..." />}>{children}</Suspense>;
}

function RoleHome() {
  const { user } = useAuth();
  const primary = resolvePrimaryRole(user?.roles);
  if (primary === "CANDIDATE") {
    return <LazyWrap><CandidateDashboardPage /></LazyWrap>;
  }
  const dest = getDefaultDashboardForRoles(user?.roles);
  if (dest && dest !== "/app") {
    return <Navigate to={dest} replace />;
  }
  return <Navigate to="/unauthorized" replace />;
}

export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<LazyWrap><HomePage /></LazyWrap>} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/unauthorized" element={<UnauthorizedPage />} />

      {/* Protected Authenticated Application Shell */}
      <Route element={<ProtectedRoute />}>
        {/* Distraction-free full-screen Assessment Player */}
        <Route
          path="/app/player/:attemptId"
          element={<LazyWrap><AssessmentPlayerPage /></LazyWrap>}
        />

        <Route path="/app" element={<AppLayout />}>
          <Route index element={<RoleHome />} />
          <Route path="overview" element={<LazyWrap><OverviewPage /></LazyWrap>} />
          <Route
            path="assessments/:assessmentId/instructions"
            element={<LazyWrap><AssessmentInstructionsPage /></LazyWrap>}
          />
          <Route path="history" element={<LazyWrap><AttemptHistoryPage /></LazyWrap>} />
          <Route path="reports" element={<LazyWrap><CandidateReportsPage /></LazyWrap>} />
          <Route path="products-access" element={<LazyWrap><CandidateProductsAccessPage /></LazyWrap>} />
          <Route path="payments" element={<LazyWrap><CandidatePaymentHistoryPage /></LazyWrap>} />
          <Route path="notifications" element={<LazyWrap><CandidateNotificationsPage /></LazyWrap>} />
          <Route path="events" element={<LazyWrap><EventCapturePage /></LazyWrap>} />
          <Route path="profile" element={<LazyWrap><ProfilePage /></LazyWrap>} />
          <Route path="settings" element={<LazyWrap><ProfilePage /></LazyWrap>} />

          {/* Support-Only Workspace */}
          <Route element={<ProtectedRoute allowedRoles={["ADMINISTRATOR", "SUPPORT"]} />}>
            <Route path="support/dashboard" element={<LazyWrap><SupportDashboardPage /></LazyWrap>} />
            <Route path="support/candidates" element={<LazyWrap><SupportCandidatesPage /></LazyWrap>} />
            <Route path="support/candidates/:id" element={<LazyWrap><SupportCandidateDetailPage /></LazyWrap>} />
            <Route path="support/payments" element={<LazyWrap><SupportPaymentsPage /></LazyWrap>} />
            <Route path="support/attempts" element={<LazyWrap><SupportAttemptsPage /></LazyWrap>} />
            <Route path="support/attempts/:id" element={<LazyWrap><SupportAttemptDetailPage /></LazyWrap>} />
            <Route path="support/activity" element={<LazyWrap><SupportActivityPage /></LazyWrap>} />
            <Route path="support/requests" element={<LazyWrap><SupportRequestsPage /></LazyWrap>} />
            <Route path="support/profile" element={<LazyWrap><ProfilePage /></LazyWrap>} />
          </Route>

          {/* Reviewer-Only Workspace */}
          <Route element={<ProtectedRoute allowedRoles={["ADMINISTRATOR", "REVIEWER"]} />}>
            <Route path="reviewer/dashboard" element={<LazyWrap><ReviewerDashboardPage /></LazyWrap>} />
            <Route path="reviewer/pending-reviews" element={<LazyWrap><ReviewerPendingPage /></LazyWrap>} />
            <Route path="reviewer/reviews/:id" element={<LazyWrap><ReviewerWorkspacePage /></LazyWrap>} />
            <Route path="reviewer/my-reviews" element={<LazyWrap><ReviewerMyReviewsPage /></LazyWrap>} />
            <Route path="reviewer/history" element={<LazyWrap><ReviewerHistoryPage /></LazyWrap>} />
            <Route path="reviewer/queue" element={<LazyWrap><ReviewerQueuePage /></LazyWrap>} />
            <Route path="reviewer/profile" element={<LazyWrap><ProfilePage /></LazyWrap>} />
          </Route>

          {/* Content Editor-Only Workspace */}
          <Route element={<ProtectedRoute allowedRoles={["ADMINISTRATOR", "CONTENT_EDITOR"]} />}>
            <Route path="editor/dashboard" element={<LazyWrap><ContentEditorDashboardPage /></LazyWrap>} />
            <Route path="editor/questions" element={<LazyWrap><EditorQuestionBankPage /></LazyWrap>} />
            <Route path="editor/questions/create" element={<LazyWrap><EditorQuestionFormPage /></LazyWrap>} />
            <Route path="editor/questions/:id" element={<LazyWrap><EditorQuestionFormPage /></LazyWrap>} />
            <Route path="editor/drafts" element={<LazyWrap><EditorDraftsPage /></LazyWrap>} />
            <Route path="editor/submissions" element={<LazyWrap><EditorSubmissionsPage /></LazyWrap>} />
            <Route path="editor/import" element={<LazyWrap><EditorImportPage /></LazyWrap>} />
            <Route path="editor/exports" element={<LazyWrap><EditorExportsPage /></LazyWrap>} />
            <Route path="editor/taxonomy" element={<LazyWrap><TaxonomyPage /></LazyWrap>} />
            <Route path="editor/assessments" element={<LazyWrap><AssessmentsPage /></LazyWrap>} />
            <Route path="editor/profile" element={<LazyWrap><ProfilePage /></LazyWrap>} />
          </Route>

          {/* Role-Guarded Content & Editorial Workspace */}
          <Route element={<ProtectedRoute allowedRoles={["ADMINISTRATOR", "CONTENT_EDITOR", "REVIEWER"]} />}>
            <Route path="admin/dashboard" element={<LazyWrap><AdminDashboardPage /></LazyWrap>} />
            <Route path="questions" element={<LazyWrap><QuestionBankPage /></LazyWrap>} />
            <Route path="taxonomy" element={<LazyWrap><TaxonomyPage /></LazyWrap>} />
            <Route path="assessments" element={<LazyWrap><AssessmentsPage /></LazyWrap>} />
            <Route
              path="results"
              element={<LazyWrap><ScoringDashboardPage /></LazyWrap>}
            />
          </Route>

          {/* Attempts (Editorial + Support) */}
          <Route element={<ProtectedRoute allowedRoles={["ADMINISTRATOR", "CONTENT_EDITOR", "REVIEWER", "SUPPORT"]} />}>
            <Route path="attempts" element={<LazyWrap><EventCapturePage /></LazyWrap>} />
          </Route>

          {/* Role-Guarded Administration & Support Boundary */}
          <Route element={<ProtectedRoute allowedRoles={["ADMINISTRATOR", "SUPPORT"]} />}>
            <Route path="admin" element={<LazyWrap><AdminBoundaryPage /></LazyWrap>} />
            <Route
              path="onboarding-consent"
              element={
                <ModulePlaceholderPage
                  title="Onboarding & Consent"
                  description="Candidate onboarding progress and versioned legal consent records."
                  phaseNote="UserConsent records exist in PostgreSQL; the dedicated administrative review table for onboarding and consents is scheduled for the next backend release."
                />
              }
            />
            <Route
              path="entitlements"
              element={<LazyWrap><EntitlementsPage /></LazyWrap>}
            />
            <Route
              path="support"
              element={<LazyWrap><SupportCenterPage /></LazyWrap>}
            />
          </Route>

          {/* Administrator-Only Operations & Commercial */}
          <Route element={<ProtectedRoute allowedRoles={["ADMINISTRATOR"]} />}>
            <Route path="admin/team-management" element={<LazyWrap><TeamManagementPage /></LazyWrap>} />
            <Route path="audit-logs" element={<LazyWrap><AuditLogsPage /></LazyWrap>} />
            <Route
              path="products"
              element={<LazyWrap><ProductsPage /></LazyWrap>}
            />
            <Route
              path="transactions"
              element={<LazyWrap><TransactionsPage /></LazyWrap>}
            />
            <Route
              path="data-exports"
              element={<LazyWrap><DataExportsPage /></LazyWrap>}
            />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
