import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { useToast } from "../../app/ToastContext";
import { PasswordField, TextField } from "../../components/FormFields";
import { extractApiErrorMessage } from "../../services/api";
import { authService } from "../../services/endpoints";

const profileSchema = z.object({
  first_name: z.string().max(100),
  last_name: z.string().max(100),
  display_name: z.string().max(150),
  phone_number: z.string().max(30),
  timezone: z.string().max(64),
  target_exam_name: z.string().max(160),
  target_exam_date: z.string().optional(),
});

const passwordSchema = z
  .object({
    current_password: z.string().min(1, "Enter your current password."),
    new_password: z.string().min(10, "New password must be at least 10 characters."),
    new_password_confirm: z.string().min(1, "Confirm your new password."),
  })
  .refine((data) => data.new_password === data.new_password_confirm, {
    message: "New passwords do not match.",
    path: ["new_password_confirm"],
  });

type ProfileValues = z.infer<typeof profileSchema>;
type PasswordValues = z.infer<typeof passwordSchema>;

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const { showToast } = useToast();
  const [profileError, setProfileError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const profileForm = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      first_name: user?.profile?.first_name || "",
      last_name: user?.profile?.last_name || "",
      display_name: user?.profile?.display_name || "",
      phone_number: user?.profile?.phone_number || "",
      timezone: user?.profile?.timezone || "UTC",
      target_exam_name: user?.candidate_profile?.target_exam_name || "",
      target_exam_date: user?.candidate_profile?.target_exam_date || "",
    },
  });

  const passwordForm = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      current_password: "",
      new_password: "",
      new_password_confirm: "",
    },
  });

  async function saveProfile(values: ProfileValues) {
    setProfileError(null);
    try {
      const updated = await authService.updateProfile({
        ...values,
        target_exam_date: values.target_exam_date || null,
      });
      setUser(updated);
      showToast("Profile updated.", "success");
    } catch (err) {
      setProfileError(extractApiErrorMessage(err));
    }
  }

  async function changePassword(values: PasswordValues) {
    setPasswordError(null);
    try {
      await authService.changePassword(values);
      passwordForm.reset();
      showToast("Password changed successfully.", "success");
    } catch (err) {
      setPasswordError(extractApiErrorMessage(err));
    }
  }

  return (
    <div>
      <div className="mb-4">
        <h1 style={{ fontSize: 28, marginBottom: 6 }}>Profile</h1>
        <p style={{ fontSize: 15, color: "var(--pt-text-secondary)", marginBottom: 0 }}>
          Manage your account details, optional exam preparation fields, and password.
        </p>
      </div>

      <div className="row g-4">
        <div className="col-lg-7">
          <div className="pt-card">
            <h2 style={{ fontSize: 18, marginBottom: 16 }}>Account details</h2>

            {profileError && (
              <div role="alert" className="pt-error-summary mb-3">
                {profileError}
              </div>
            )}

            <form onSubmit={profileForm.handleSubmit(saveProfile)} noValidate>
              <TextField
                id="profile-email"
                label="Email address"
                value={user?.email || ""}
                disabled
                hint="Email address is your permanent login identifier."
              />

              <div className="row g-2">
                <div className="col-sm-6">
                  <TextField
                    id="profile-first-name"
                    label="First name"
                    error={profileForm.formState.errors.first_name?.message}
                    {...profileForm.register("first_name")}
                  />
                </div>
                <div className="col-sm-6">
                  <TextField
                    id="profile-last-name"
                    label="Last name"
                    error={profileForm.formState.errors.last_name?.message}
                    {...profileForm.register("last_name")}
                  />
                </div>
              </div>

              <TextField
                id="profile-display-name"
                label="Display name"
                error={profileForm.formState.errors.display_name?.message}
                {...profileForm.register("display_name")}
              />

              <div className="row g-2">
                <div className="col-sm-6">
                  <TextField
                    id="profile-phone"
                    label="Phone number (optional)"
                    {...profileForm.register("phone_number")}
                  />
                </div>
                <div className="col-sm-6">
                  <TextField
                    id="profile-timezone"
                    label="Timezone"
                    hint="e.g. UTC, America/New_York"
                    {...profileForm.register("timezone")}
                  />
                </div>
              </div>

              <div
                className="pt-3 mt-2 mb-3"
                style={{ borderTop: "1px solid var(--pt-border)" }}
              >
                <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 12 }}>
                  Candidate onboarding (optional)
                </div>
                <div className="row g-2">
                  <div className="col-sm-7">
                    <TextField
                      id="profile-target-exam"
                      label="Target licensure exam"
                      placeholder="e.g. NPTE"
                      {...profileForm.register("target_exam_name")}
                    />
                  </div>
                  <div className="col-sm-5">
                    <TextField
                      id="profile-exam-date"
                      type="date"
                      label="Target date"
                      {...profileForm.register("target_exam_date")}
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={profileForm.formState.isSubmitting}
                className="pt-btn pt-btn-primary"
              >
                {profileForm.formState.isSubmitting && (
                  <Loader2 size={16} strokeWidth={1.75} style={{ animation: "ptSpin 0.9s linear infinite" }} aria-hidden="true" />
                )}
                <span>Save changes</span>
              </button>
            </form>
          </div>
        </div>

        <div className="col-lg-5">
          <div className="pt-card">
            <h2 style={{ fontSize: 18, marginBottom: 16 }}>Change password</h2>

            {passwordError && (
              <div role="alert" className="pt-error-summary mb-3">
                {passwordError}
              </div>
            )}

            <form onSubmit={passwordForm.handleSubmit(changePassword)} noValidate>
              <PasswordField
                id="pw-current"
                label="Current password"
                autoComplete="current-password"
                error={passwordForm.formState.errors.current_password?.message}
                {...passwordForm.register("current_password")}
              />
              <PasswordField
                id="pw-new"
                label="New password"
                autoComplete="new-password"
                hint="Minimum 10 characters."
                error={passwordForm.formState.errors.new_password?.message}
                {...passwordForm.register("new_password")}
              />
              <PasswordField
                id="pw-confirm"
                label="Confirm new password"
                autoComplete="new-password"
                error={passwordForm.formState.errors.new_password_confirm?.message}
                {...passwordForm.register("new_password_confirm")}
              />

              <button
                type="submit"
                disabled={passwordForm.formState.isSubmitting}
                className="pt-btn pt-btn-secondary w-100"
              >
                {passwordForm.formState.isSubmitting && (
                  <Loader2 size={16} strokeWidth={1.75} style={{ animation: "ptSpin 0.9s linear infinite" }} aria-hidden="true" />
                )}
                <span>Update password</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
