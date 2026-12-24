import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { useToast } from "../../app/ToastContext";
import { PasswordField, TextField } from "../../components/FormFields";
import { AuthLayout } from "../../layouts/AuthLayout";
import { extractApiErrorMessage } from "../../services/api";
import { PRIVACY_VERSION, TERMS_VERSION } from "../../services/endpoints";

const registerSchema = z
  .object({
    first_name: z.string().max(100).optional(),
    last_name: z.string().max(100).optional(),
    email: z.string().trim().email("Enter a valid email address."),
    password: z
      .string()
      .min(10, "Password must be at least 10 characters long."),
    password_confirm: z.string().min(1, "Confirm your password."),
    terms_accepted: z.boolean().refine((v) => v, {
      message: "You must accept the Terms of Service.",
    }),
    privacy_accepted: z.boolean().refine((v) => v, {
      message: "You must accept the Privacy Policy.",
    }),
  })
  .refine((data) => data.password === data.password_confirm, {
    message: "Passwords do not match.",
    path: ["password_confirm"],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const { register: registerAccount } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      first_name: "",
      last_name: "",
      email: "",
      password: "",
      password_confirm: "",
      terms_accepted: false,
      privacy_accepted: false,
    },
  });

  async function onSubmit(values: RegisterFormValues) {
    setServerError(null);
    try {
      await registerAccount(values);
      showToast(
        "Your account has been created successfully. Please verify your email to continue.",
        "success"
      );
      navigate("/verify-email", { replace: true });
    } catch (err) {
      setServerError(extractApiErrorMessage(err));
      errorSummaryRef.current?.focus();
    }
  }

  return (
    <AuthLayout maxWidth={468}>
      <div className="mb-4 text-center">
        <h2 style={{ fontSize: 24, fontWeight: 600, marginBottom: 6 }}>Create your account</h2>
        <p style={{ fontSize: 14, color: "var(--pt-text-secondary)", marginBottom: 0 }}>
          Join PTLens and begin your assessment journey.
        </p>
      </div>

      {serverError && (
        <div ref={errorSummaryRef} tabIndex={-1} role="alert" className="pt-error-summary mb-3">
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="row g-2">
          <div className="col-sm-6">
            <TextField
              id="reg-first-name"
              label="First name (optional)"
              autoComplete="given-name"
              error={errors.first_name?.message}
              {...register("first_name")}
            />
          </div>
          <div className="col-sm-6">
            <TextField
              id="reg-last-name"
              label="Last name (optional)"
              autoComplete="family-name"
              error={errors.last_name?.message}
              {...register("last_name")}
            />
          </div>
        </div>

        <TextField
          id="reg-email"
          type="email"
          label="Email address"
          autoComplete="email"
          placeholder="you@example.com"
          error={errors.email?.message}
          {...register("email")}
        />

        <PasswordField
          id="reg-password"
          label="Password"
          autoComplete="new-password"
          hint="Minimum 10 characters; avoid common passwords."
          error={errors.password?.message}
          {...register("password")}
        />

        <PasswordField
          id="reg-password-confirm"
          label="Confirm password"
          autoComplete="new-password"
          error={errors.password_confirm?.message}
          {...register("password_confirm")}
        />

        <div className="mb-3">
          <div className="form-check mb-2">
            <input
              id="reg-terms"
              type="checkbox"
              className="form-check-input"
              {...register("terms_accepted")}
            />
            <label htmlFor="reg-terms" className="form-check-label" style={{ fontSize: 13 }}>
              I accept the Terms of Service{" "}
              <span className="pt-mono" style={{ fontSize: 11, color: "var(--pt-text-muted)" }}>
                ({TERMS_VERSION})
              </span>
            </label>
            {errors.terms_accepted && (
              <div className="pt-field-error" role="alert">
                {errors.terms_accepted.message}
              </div>
            )}
          </div>

          <div className="form-check">
            <input
              id="reg-privacy"
              type="checkbox"
              className="form-check-input"
              {...register("privacy_accepted")}
            />
            <label htmlFor="reg-privacy" className="form-check-label" style={{ fontSize: 13 }}>
              I accept the Privacy Policy{" "}
              <span className="pt-mono" style={{ fontSize: 11, color: "var(--pt-text-muted)" }}>
                ({PRIVACY_VERSION})
              </span>
            </label>
            {errors.privacy_accepted && (
              <div className="pt-field-error" role="alert">
                {errors.privacy_accepted.message}
              </div>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="pt-btn pt-btn-primary w-100"
        >
          {isSubmitting && (
            <Loader2 size={16} strokeWidth={1.75} style={{ animation: "ptSpin 0.9s linear infinite" }} aria-hidden="true" />
          )}
          <span>{isSubmitting ? "Creating account" : "Create account"}</span>
        </button>
      </form>

      <div
        className="mt-4 pt-3 text-center"
        style={{ borderTop: "1px solid var(--pt-border)", fontSize: 14, color: "var(--pt-text-secondary)" }}
      >
        Already have an account?{" "}
        <Link to="/login" style={{ fontWeight: 500, textDecoration: "none" }}>
          Sign in
        </Link>
      </div>
    </AuthLayout>
  );
}
