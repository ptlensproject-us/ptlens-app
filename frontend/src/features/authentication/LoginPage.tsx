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

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const from = (location.state as { from?: string } | null)?.from || "/app";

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
      await login(values.email, values.password);
      showToast("Signed in successfully.", "success");
      navigate(from, { replace: true });
    } catch (err) {
      setServerError(extractApiErrorMessage(err));
      errorSummaryRef.current?.focus();
    }
  }

  return (
    <AuthLayout>
      <div className="mb-4">
        <h2 style={{ fontSize: 24, marginBottom: 6 }}>Sign in</h2>
        <p style={{ fontSize: 14, color: "var(--pt-text-secondary)", marginBottom: 0 }}>
          Enter your email and password to access your PTLens workspace.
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
          Create candidate account
        </Link>
      </div>
    </AuthLayout>
  );
}
