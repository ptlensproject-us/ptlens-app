import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { notificationsService } from "../../services/endpoints";
import type { NotificationItem } from "../../types";

export function CandidateNotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await notificationsService.list();
      setItems(res.results);
      setUnreadCount(res.unread_count);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function markRead(id: string) {
    try {
      await notificationsService.markRead(id);
      await load();
    } catch {
      // ignore
    }
  }

  async function markAll() {
    try {
      await notificationsService.markAllRead();
      await load();
    } catch {
      // ignore
    }
  }

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div>
          <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>Notifications</h1>
          <p className="pt-caption mt-1 mb-0">{unreadCount} unread notification{unreadCount === 1 ? "" : "s"}.</p>
        </div>
        {unreadCount > 0 && (
          <button type="button" className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1" onClick={markAll}>
            <CheckCheck size={14} aria-hidden="true" />
            Mark all as read
          </button>
        )}
      </div>

      {error && <div role="alert" className="pt-error-summary">{error}</div>}

      <div className="pt-card">
        {loading ? (
          <Skeleton width="100%" height={80} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Bell size={22} aria-hidden="true" />}
            title="You're all caught up"
            description="Assessment assignments, access activations, and report alerts will appear here."
          />
        ) : (
          <div className="d-flex flex-column gap-2">
            {items.map((n) => (
              <div
                key={n.id}
                className="p-3 rounded border d-flex flex-wrap justify-content-between align-items-start gap-2"
                style={{
                  borderColor: "var(--pt-border)",
                  background: n.is_read ? "var(--pt-surface)" : "var(--pt-primary-light)",
                }}
              >
                <div>
                  <div className="small fw-semibold">{n.title}</div>
                  <div className="small text-muted">{n.message}</div>
                  <div className="pt-caption mt-1">{new Date(n.created_at).toLocaleString()}</div>
                </div>
                <div className="d-flex gap-2">
                  {n.link && (
                    <Link to={n.link} className="btn btn-sm btn-outline-secondary">Open</Link>
                  )}
                  {!n.is_read && (
                    <button type="button" className="btn btn-sm btn-link text-decoration-none" onClick={() => markRead(n.id)}>
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
