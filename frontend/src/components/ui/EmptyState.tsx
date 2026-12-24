import type { ReactNode } from "react";

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div
      className="d-flex flex-column align-items-center justify-content-center text-center"
      style={{ padding: "36px 20px", gap: 10 }}
    >
      {icon && (
        <div
          className="d-inline-flex align-items-center justify-content-center"
          style={{
            width: 48,
            height: 48,
            borderRadius: 12,
            backgroundColor: "var(--pt-primary-light)",
            color: "var(--pt-primary)",
            marginBottom: 4,
          }}
          aria-hidden="true"
        >
          {icon}
        </div>
      )}
      <div style={{ fontSize: 15, fontWeight: 600, color: "var(--pt-text-primary)" }}>
        {title}
      </div>
      <div style={{ fontSize: 13, color: "var(--pt-text-secondary)", maxWidth: 360 }}>
        {description}
      </div>
      {action && <div style={{ marginTop: 6 }}>{action}</div>}
    </div>
  );
}
