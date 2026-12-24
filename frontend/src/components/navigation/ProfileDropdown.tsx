import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronDown, LogOut, Settings, User as UserIcon } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { useToast } from "../../app/ToastContext";
import { getRoleDisplayLabel, resolvePrimaryRole } from "../../utils/roleRouting";

function getInitials(displayName: string, email: string): string {
  const source = (displayName || email || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function ProfileDropdown() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(event: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const displayName =
    user?.profile?.display_name ||
    `${user?.profile?.first_name || ""} ${user?.profile?.last_name || ""}`.trim() ||
    user?.email ||
    "User";

  const primaryRole = resolvePrimaryRole(user?.roles);
  const roleLabel = getRoleDisplayLabel(primaryRole);

  const initials = getInitials(displayName, user?.email || "");

  async function handleSignOut() {
    setOpen(false);
    await logout();
    showToast("Signed out of PTLens.", "info");
    navigate("/login", { replace: true });
  }

  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      <button
        type="button"
        className="pt-profile-trigger"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="pt-avatar" aria-hidden="true">
          {initials}
        </span>
        <span className="d-none d-sm-flex flex-column align-items-start text-start">
          <span
            style={{
              fontSize: 14,
              fontWeight: 500,
              lineHeight: "18px",
              color: "var(--pt-text-primary)",
              maxWidth: 160,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {displayName}
          </span>
          <span
            style={{
              fontSize: 12,
              lineHeight: "16px",
              color: "var(--pt-text-secondary)",
            }}
          >
            {roleLabel}
          </span>
        </span>
        <ChevronDown
          size={15}
          strokeWidth={1.75}
          className="d-none d-sm-block"
          style={{ color: "var(--pt-text-secondary)" }}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="pt-dropdown-panel" style={{ width: 240, padding: 8 }}>
          <div
            style={{
              padding: "8px 12px 10px",
              borderBottom: "1px solid var(--pt-border)",
              marginBottom: 4,
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--pt-text-primary)" }}>
              {displayName}
            </div>
            <div
              style={{
                fontSize: 12,
                color: "var(--pt-text-secondary)",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {user?.email}
            </div>
          </div>

          <Link
            to="/app/profile"
            className="pt-dropdown-item"
            onClick={() => setOpen(false)}
          >
            <UserIcon size={15} strokeWidth={1.75} style={{ color: "var(--pt-text-secondary)" }} aria-hidden="true" />
            <span>Account Profile</span>
          </Link>

          <Link
            to="/app/settings"
            className="pt-dropdown-item"
            onClick={() => setOpen(false)}
          >
            <Settings size={15} strokeWidth={1.75} style={{ color: "var(--pt-text-secondary)" }} aria-hidden="true" />
            <span>Account Settings</span>
          </Link>

          <div style={{ borderTop: "1px solid var(--pt-border)", marginTop: 4, paddingTop: 4 }}>
            <button
              type="button"
              className="pt-dropdown-item pt-dropdown-item-danger"
              onClick={handleSignOut}
            >
              <LogOut size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
