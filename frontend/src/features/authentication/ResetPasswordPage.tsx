import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CheckCircle2, Loader2 } from "lucide-react";
import { PasswordField, TextField } from "../../components/FormFields";
import { AuthLayout } from "../../layouts/AuthLayout";
import { extractApiErrorMessage } from "../../services/api";
import { authService } from "../../services/endpoints";

const resetSchema = z
  .object({
    token: z.string().trim().min(1, "Reset token is required."),
    new_password: z.string().min(10, "Password must be at least 10 characters long."),
    new_password_confirm: z.string().min(1, "Confirm your new password."),
  })
  .refine((data) => data.new_password === data.new_password_confirm, {
    message: "Passwords do not match.",
    path: ["new_password_confirm"],
  });

type ResetValues = z.infer<typeof resetSchema>;

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get("token") || "";
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { token: initialToken, new_password: "", new_password_confirm: "" },
  });

  async function onSubmit(values: ResetValues) {
    setServerError(null);
    try {
      const res = await authService.resetPassword(values);
      setSuccessMsg(res.detail);
    } catch (err) {
      setServerError(extractApiErrorMessage(err));
    }
  }

  return (
    <AuthLayout>
      <div className="mb-4">
        <h2 style={{ fontSize: 24, marginBottom: 6 }}>Set new password</h2>
        <p style={{ fontSize: 14, color: "var(--pt-text-secondary)", marginBottom: 0 }}>
          Choose a strong password of at least 10 characters.
        </p>
      </div>

      {successMsg ? (
        <div className="pt-alert-success d-flex align-items-start gap-2 mb-3" role="status">
          <CheckCircle2 size={18} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <div>{successMsg}</div>
        </div>
      ) : (
        <>
          {serverError && (
            <div role="alert" className="pt-error-summary mb-3">
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            {!initialToken && (
              <TextField
                id="reset-token"
                label="Reset token"
                placeholder="Paste token from email"
                error={errors.token?.message}
                {...register("token")}
              />
            )}

            <PasswordField
              id="reset-password"
              label="New password"
              autoComplete="new-password"
              error={errors.new_password?.message}
              {...register("new_password")}
            />

            <PasswordField
              id="reset-password-confirm"
              label="Confirm new password"
              autoComplete="new-password"
              error={errors.new_password_confirm?.message}
              {...register("new_password_confirm")}
            />

            <button
              type="submit"
              disabled={isSubmitting}
              className="pt-btn pt-btn-primary w-100"
            >
              {isSubmitting && (
                <Loader2 size={16} strokeWidth={1.75} style={{ animation: "ptSpin 0.9s linear infinite" }} aria-hidden="true" />
              )}
              <span>{isSubmitting ? "Updating password" : "Update password"}</span>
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
