import { useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { useToast } from "../../app/ToastContext";
import { PasswordField, TextField } from "../../components/FormFields";
import { AuthLayout } from "../../layouts/AuthLayout";
import { extractApiErrorMessage } from "../../services/api";
import { getDefaultDashboardForRoles, isRouteAllowedForRole, resolvePrimaryRole } from "../../utils/roleRouting";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const requestedFrom = (location.state as { from?: string } | null)?.from;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: LoginFormValues) {
    setServerError(null);
    try {
      const authenticatedUser = await login(values.email, values.password);
      const roleDestination = getDefaultDashboardForRoles(authenticatedUser.roles);
      if (!roleDestination) {
        await logout();
        setServerError(
          "Your account does not have a valid application role assigned. Contact an administrator."
        );
        errorSummaryRef.current?.focus();
        return;
      }
      const primaryRole = resolvePrimaryRole(authenticatedUser.roles);
      showToast("Signed in successfully.", "success");
      const safeRequested =
        requestedFrom &&
        requestedFrom !== "/app" &&
        isRouteAllowedForRole(requestedFrom, primaryRole)
          ? requestedFrom
          : null;
      navigate(safeRequested || roleDestination, { replace: true });
    } catch (err) {
      setServerError(extractApiErrorMessage(err));
      errorSummaryRef.current?.focus();
    }
  }

  return (
    <AuthLayout maxWidth={440}>
      <div className="mb-4 text-center">
        <h2 style={{ fontSize: 24, fontWeight: 600, marginBottom: 6 }}>Welcome back</h2>
        <p style={{ fontSize: 14, color: "var(--pt-text-secondary)", marginBottom: 0 }}>
          Sign in to your account to continue.
        </p>
      </div>

      {serverError && (
        <div
          ref={errorSummaryRef}
          tabIndex={-1}
          role="alert"
          className="pt-error-summary mb-3"
        >
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <TextField
          id="login-email"
          type="email"
          label="Email address"
          autoComplete="email"
          placeholder="you@example.com"
          error={errors.email?.message}
          {...register("email")}
        />

        <PasswordField
          id="login-password"
          label="Password"
          autoComplete="current-password"
          placeholder="Enter your password"
          error={errors.password?.message}
          {...register("password")}
        />

        <div className="d-flex justify-content-end mb-3">
          <Link
            to="/forgot-password"
            style={{ fontSize: 13, fontWeight: 500, textDecoration: "none" }}
          >
            Forgot password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="pt-btn pt-btn-primary w-100"
        >
          {isSubmitting && (
            <Loader2 size={16} strokeWidth={1.75} style={{ animation: "ptSpin 0.9s linear infinite" }} aria-hidden="true" />
          )}
          <span>{isSubmitting ? "Signing in" : "Sign in"}</span>
        </button>
      </form>

      <div
        className="mt-4 pt-3 text-center"
        style={{ borderTop: "1px solid var(--pt-border)", fontSize: 14, color: "var(--pt-text-secondary)" }}
      >
        New to PTLens?{" "}
        <Link to="/register" style={{ fontWeight: 500, textDecoration: "none" }}>
          Create an account
        </Link>
      </div>
    </AuthLayout>
  );
}
