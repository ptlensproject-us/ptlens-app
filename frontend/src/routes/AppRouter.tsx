import { Navigate, Route, Routes } from "react-router-dom";
import { NotFoundPage, UnauthorizedPage } from "../components/ErrorPages";
import { AdminBoundaryPage } from "../features/administration/AdminBoundaryPage";
import { ForgotPasswordPage } from "../features/authentication/ForgotPasswordPage";
import { LoginPage } from "../features/authentication/LoginPage";
import { RegisterPage } from "../features/authentication/RegisterPage";
import { ResetPasswordPage } from "../features/authentication/ResetPasswordPage";
import { VerifyEmailPage } from "../features/authentication/VerifyEmailPage";
import { EventCapturePage } from "../features/profile/EventCapturePage";
import { OverviewPage } from "../features/profile/OverviewPage";
import { ProfilePage } from "../features/profile/ProfilePage";
import { AppLayout } from "../layouts/AppLayout";
import { ProtectedRoute } from "./ProtectedRoute";

export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/unauthorized" element={<UnauthorizedPage />} />

      {/* Protected Authenticated Application Shell */}
      <Route element={<ProtectedRoute />}>
        <Route path="/app" element={<AppLayout />}>
          <Route index element={<OverviewPage />} />
          <Route path="events" element={<EventCapturePage />} />
          <Route path="profile" element={<ProfilePage />} />

          {/* Role-Guarded Administration Boundary */}
          <Route element={<ProtectedRoute allowedRoles={["ADMINISTRATOR", "SUPPORT"]} />}>
            <Route path="admin" element={<AdminBoundaryPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
