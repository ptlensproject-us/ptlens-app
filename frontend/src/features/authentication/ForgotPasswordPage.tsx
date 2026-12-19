import { useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, MailCheck } from "lucide-react";
import { TextField } from "../../components/FormFields";
import { AuthLayout } from "../../layouts/AuthLayout";
import { extractApiErrorMessage } from "../../services/api";
import { authService } from "../../services/endpoints";

const forgotSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
});

type ForgotValues = z.infer<typeof forgotSchema>;

export function ForgotPasswordPage() {
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
  });

  async function onSubmit(values: ForgotValues) {
    setServerError(null);
    try {
      const res = await authService.forgotPassword(values.email);
      setSubmittedMsg(res.detail);
    } catch (err) {
      setServerError(extractApiErrorMessage(err));
    }
  }

  return (
    <AuthLayout>
      <div className="mb-4">
        <h2 style={{ fontSize: 24, marginBottom: 6 }}>Reset password</h2>
        <p style={{ fontSize: 14, color: "var(--pt-text-secondary)", marginBottom: 0 }}>
          Enter the email associated with your account and we will send a single-use reset link.
        </p>
      </div>

      {submittedMsg ? (
        <div className="pt-alert-success d-flex align-items-start gap-2 mb-3" role="status">
          <MailCheck size={18} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <div>
            <div>{submittedMsg}</div>
            <div className="mt-1" style={{ fontSize: 12 }}>
              In development mode, reset links are written to the backend server console.
            </div>
          </div>
        </div>
      ) : (
        <>
          {serverError && (
            <div role="alert" className="pt-error-summary mb-3">
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <TextField
              id="forgot-email"
              type="email"
              label="Email address"
              autoComplete="email"
              placeholder="you@example.com"
              error={errors.email?.message}
              {...register("email")}
            />

            <button
              type="submit"
              disabled={isSubmitting}
              className="pt-btn pt-btn-primary w-100"
            >
              {isSubmitting && (
                <Loader2 size={16} strokeWidth={1.75} style={{ animation: "ptSpin 0.9s linear infinite" }} aria-hidden="true" />
              )}
              <span>{isSubmitting ? "Sending link" : "Send reset link"}</span>
            </button>
          </form>
        </>
      )}

      <div
        className="mt-4 pt-3 text-center"
        style={{ borderTop: "1px solid var(--pt-border)", fontSize: 14 }}
      >
        <Link to="/login" style={{ fontWeight: 500, textDecoration: "none" }}>
          Back to sign in
        </Link>
      </div>
    </AuthLayout>
  );
}
