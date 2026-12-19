import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Loader2, Mail } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { useToast } from "../../app/ToastContext";
import { AuthLayout } from "../../layouts/AuthLayout";
import { extractApiErrorMessage } from "../../services/api";
import { authService } from "../../services/endpoints";

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const { user, isAuthenticated, refreshUser } = useAuth();
  const { showToast } = useToast();

  const [status, setStatus] = useState<"idle" | "verifying" | "verified" | "error">(
    token ? "verifying" : user?.is_email_verified ? "verified" : "idle"
  );
  const [message, setMessage] = useState<string>(
    token
      ? "Verifying your email address..."
      : user?.is_email_verified
      ? "Your email address is verified."
      : "Check your inbox for a single-use verification link."
  );
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    authService
      .verifyEmail(token)
      .then(async (res) => {
        if (!active) return;
        setStatus("verified");
        setMessage(res.detail);
        if (isAuthenticated) {
          await refreshUser().catch(() => undefined);
        }
      })
      .catch((err) => {
        if (!active) return;
        setStatus("error");
        setMessage(extractApiErrorMessage(err));
      });
    return () => {
      active = false;
    };
  }, [token, isAuthenticated, refreshUser]);

  async function handleResend() {
    setResending(true);
    try {
      const res = await authService.resendVerification();
      showToast(res.detail, "success");
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthLayout>
      <div className="mb-4">
        <h2 style={{ fontSize: 24, marginBottom: 6 }}>Email verification</h2>
        <p style={{ fontSize: 14, color: "var(--pt-text-secondary)", marginBottom: 0 }}>
          Account verification status for PTLens.
        </p>
      </div>

      {status === "verifying" && (
        <div className="pt-alert-info d-flex align-items-center gap-2 mb-3" role="status">
          <Loader2 size={16} strokeWidth={1.75} style={{ animation: "ptSpin 0.9s linear infinite" }} aria-hidden="true" />
          <span>{message}</span>
        </div>
      )}

      {status === "verified" && (
        <div className="pt-alert-success d-flex align-items-start gap-2 mb-3" role="status">
          <CheckCircle2 size={18} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <span>{message}</span>
        </div>
      )}

      {status === "error" && (
        <div className="pt-error-summary d-flex align-items-start gap-2 mb-3" role="alert">
          <AlertCircle size={18} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <span>{message}</span>
        </div>
      )}

      {status === "idle" && (
        <div className="pt-alert-info d-flex align-items-start gap-2 mb-3" role="status">
          <Mail size={18} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <div>
            <div>{message}</div>
            <div className="mt-1" style={{ fontSize: 12 }}>
              In development mode, verification links are logged to the backend console.
            </div>
          </div>
        </div>
      )}

      <div className="d-flex flex-column gap-2">
        {isAuthenticated && status !== "verified" && (
          <button
            type="button"
            disabled={resending}
            onClick={handleResend}
            className="pt-btn pt-btn-secondary w-100"
          >
            {resending ? "Sending verification email" : "Resend verification email"}
          </button>
        )}

        <Link
          to={isAuthenticated ? "/app" : "/login"}
          className="pt-btn pt-btn-primary w-100"
        >
          {isAuthenticated ? "Continue to workspace" : "Go to sign in"}
        </Link>
      </div>
    </AuthLayout>
  );
}
