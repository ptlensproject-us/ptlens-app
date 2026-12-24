import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import { notificationsService } from "../../services/endpoints";
import type { NotificationItem } from "../../types";

export function NotificationDropdown() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await notificationsService.list();
      setItems(data.results);
      setUnreadCount(data.unread_count);
    } catch {
      setError("Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    function onClickOutside(event: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  async function handleToggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      await loadNotifications();
    }
  }

  async function handleMarkRead(item: NotificationItem) {
    if (!item.is_read) {
      try {
        await notificationsService.markRead(item.id);
        setItems((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch {
        // Keep current state on error
      }
    }
    if (item.link) {
      setOpen(false);
      navigate(item.link);
    }
  }

  async function handleMarkAllRead() {
    try {
      await notificationsService.markAllRead();
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {
      setError("Failed to mark notifications as read.");
    }
  }

  function formatTimestamp(iso: string) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      <button
        type="button"
        className="pt-icon-btn"
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
        aria-expanded={open}
        onClick={handleToggle}
      >
        <Bell size={18} strokeWidth={1.75} aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="pt-notif-badge">{unreadCount > 99 ? "99+" : unreadCount}</span>
        )}
      </button>

      {open && (
        <div
          className="pt-dropdown-panel"
          style={{ width: 340, maxWidth: "calc(100vw - 32px)", padding: 14 }}
        >
          <div
            className="d-flex align-items-center justify-content-between"
            style={{
              paddingBottom: 10,
              marginBottom: 8,
              borderBottom: "1px solid var(--pt-border)",
            }}
          >
            <span style={{ fontSize: 14, fontWeight: 600, color: "var(--pt-text-primary)" }}>
              Notifications
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                className="d-inline-flex align-items-center gap-1"
                onClick={handleMarkAllRead}
                style={{
                  background: "transparent",
                  border: "none",
                  padding: 0,
                  fontSize: 12,
                  fontWeight: 500,
                  color: "var(--pt-primary)",
                  cursor: "pointer",
                }}
              >
                <CheckCheck size={13} aria-hidden="true" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {loading ? (
            <div className="py-3 text-center" style={{ fontSize: 13, color: "var(--pt-text-secondary)" }}>
              Loading notifications...
            </div>
          ) : error ? (
            <div className="py-2" style={{ fontSize: 13, color: "var(--pt-danger-text)" }}>
              {error}
            </div>
          ) : items.length === 0 ? (
            <div className="py-4 text-center" style={{ fontSize: 13, color: "var(--pt-text-secondary)" }}>
              No notifications yet.
            </div>
          ) : (
            <ul
              className="list-unstyled m-0 d-flex flex-column gap-2"
              style={{ maxHeight: 320, overflowY: "auto" }}
            >
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleMarkRead(item)}
                    className="w-100 text-start border-0"
                    style={{
                      padding: "10px 12px",
                      borderRadius: "var(--pt-radius-md)",
                      backgroundColor: item.is_read
                        ? "transparent"
                        : "var(--pt-primary-light)",
                      cursor: "pointer",
                    }}
                  >
                    <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: item.is_read ? 500 : 600,
                          color: "var(--pt-text-primary)",
                        }}
                      >
                        {item.title}
                      </span>
                      {!item.is_read && (
                        <span
                          aria-hidden="true"
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: "50%",
                            backgroundColor: "var(--pt-primary)",
                            flexShrink: 0,
                          }}
                        />
                      )}
                    </div>
                    {item.message && (
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--pt-text-secondary)",
                          marginBottom: 4,
                        }}
                      >
                        {item.message}
                      </div>
                    )}
                    <div style={{ fontSize: 11, color: "var(--pt-text-muted)" }}>
                      {item.category} · {formatTimestamp(item.created_at)}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
