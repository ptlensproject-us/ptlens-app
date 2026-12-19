import { forwardRef, useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  error?: string;
  hint?: string;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(
  ({ id, label, error, hint, className = "", ...props }, ref) => {
    const errorId = `${id}-error`;
    const hintId = `${id}-hint`;
    const describedBy = [error ? errorId : null, hint ? hintId : null]
      .filter(Boolean)
      .join(" ");

    return (
      <div className="mb-3">
        <label htmlFor={id} className="pt-label">
          {label}
        </label>
        <input
          ref={ref}
          id={id}
          className={`pt-input ${error ? "pt-input-error" : ""} ${className}`}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy || undefined}
          {...props}
        />
        {hint && !error && (
          <div id={hintId} className="mt-1" style={{ fontSize: 12, color: "var(--pt-text-muted)" }}>
            {hint}
          </div>
        )}
        {error && (
          <div id={errorId} className="pt-field-error" role="alert">
            {error}
          </div>
        )}
      </div>
    );
  }
);
TextField.displayName = "TextField";

export const PasswordField = forwardRef<HTMLInputElement, Omit<TextFieldProps, "type">>(
  ({ id, label, error, hint, className = "", ...props }, ref) => {
    const [visible, setVisible] = useState(false);
    const errorId = `${id}-error`;
    const hintId = `${id}-hint`;
    const describedBy = [error ? errorId : null, hint ? hintId : null]
      .filter(Boolean)
      .join(" ");

    return (
      <div className="mb-3">
        <label htmlFor={id} className="pt-label">
          {label}
        </label>
        <div className="position-relative">
          <input
            ref={ref}
            id={id}
            type={visible ? "text" : "password"}
            className={`pt-input ${error ? "pt-input-error" : ""} ${className}`}
            style={{ paddingRight: 44 }}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy || undefined}
            {...props}
          />
          <button
            type="button"
            onClick={() => setVisible((prev) => !prev)}
            aria-label={visible ? "Hide password" : "Show password"}
            style={{
              position: "absolute",
              right: 4,
              top: "50%",
              transform: "translateY(-50%)",
              width: 36,
              height: 36,
              border: "none",
              background: "transparent",
              color: "var(--pt-text-muted)",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 6,
            }}
          >
            {visible ? (
              <EyeOff size={16} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Eye size={16} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        </div>
        {hint && !error && (
          <div id={hintId} className="mt-1" style={{ fontSize: 12, color: "var(--pt-text-muted)" }}>
            {hint}
          </div>
        )}
        {error && (
          <div id={errorId} className="pt-field-error" role="alert">
            {error}
          </div>
        )}
      </div>
    );
  }
);
PasswordField.displayName = "PasswordField";
