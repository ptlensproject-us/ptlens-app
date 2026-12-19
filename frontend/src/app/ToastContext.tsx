import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

type ToastVariant = "success" | "error" | "info";

interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = "info") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, variant }]);
      window.setTimeout(() => dismiss(id), 4500);
    },
    [dismiss]
  );

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pt-toast-stack" aria-live="polite" aria-atomic="true">
        {toasts.map((toast) => (
          <div key={toast.id} className="pt-toast" role="status">
            {toast.variant === "success" && (
              <CheckCircle2 size={16} strokeWidth={1.75} style={{ color: "var(--pt-success)", flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            )}
            {toast.variant === "error" && (
              <AlertCircle size={16} strokeWidth={1.75} style={{ color: "var(--pt-danger)", flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            )}
            {toast.variant === "info" && (
              <Info size={16} strokeWidth={1.75} style={{ color: "var(--pt-accent)", flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            )}
            <span className="flex-grow-1">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss notification"
              style={{
                border: "none",
                background: "transparent",
                color: "var(--pt-text-muted)",
                padding: 2,
                cursor: "pointer",
                display: "inline-flex",
              }}
            >
              <X size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used inside ToastProvider");
  }
  return ctx;
}
