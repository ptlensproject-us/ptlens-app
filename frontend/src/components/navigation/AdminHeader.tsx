import { Menu } from "lucide-react";
import { GlobalSearch } from "./GlobalSearch";
import { NotificationDropdown } from "./NotificationDropdown";
import { ProfileDropdown } from "./ProfileDropdown";

export function AdminHeader({
  title = "Admin Dashboard",
  onOpenSidebar,
}: {
  title?: string;
  onOpenSidebar: () => void;
}) {
  return (
    <header className="pt-topbar">
      <div className="d-flex align-items-center gap-3" style={{ flexShrink: 0 }}>
        <button
          type="button"
          className="pt-icon-btn d-lg-none"
          aria-label="Open navigation menu"
          onClick={onOpenSidebar}
        >
          <Menu size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <span
          style={{
            fontSize: 19,
            fontWeight: 600,
            letterSpacing: "-0.2px",
            color: "var(--pt-text-primary)",
            whiteSpace: "nowrap",
          }}
        >
          {title}
        </span>
      </div>

      <GlobalSearch />

      <div className="d-flex align-items-center gap-2 gap-sm-3" style={{ flexShrink: 0 }}>
        <NotificationDropdown />
        <ProfileDropdown />
      </div>
    </header>
  );
}
