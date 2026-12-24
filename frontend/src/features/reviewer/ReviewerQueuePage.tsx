import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, CheckCircle2 } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { reviewerService } from "../../services/endpoints";
import type { ReviewerQueueItem } from "../../types";

export function ReviewerQueuePage() {
  const [pending, setPending] = useState<ReviewerQueueItem[]>([]);
  const [approved, setApproved] = useState<ReviewerQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await reviewerService.getQueue();
      setPending(res.pending);
      setApproved(res.recently_approved);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div>
        <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>
          Review Queue
        </h1>
        <p className="pt-caption mt-1 mb-0">
          Read-only workload queue ordered oldest-first so waiting submissions are reviewed promptly.
        </p>
      </div>

      {error && <div role="alert" className="pt-error-summary">{error}</div>}

      <div className="row g-3">
        <div className="col-12 col-lg-7">
          <div className="pt-card h-100 p-0 overflow-hidden">
            <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--pt-border)" }}>
              <h2 className="pt-section-title mb-0" style={{ fontSize: 17 }}>
                Pending Submissions ({pending.length})
              </h2>
            </div>
            <div className="p-3">
              {loading ? (
                <Skeleton width="100%" height={48} />
              ) : pending.length === 0 ? (
                <EmptyState
                  icon={<BookOpen size={22} aria-hidden="true" />}
                  title="No waiting submissions"
                  description="All submitted questions have been reviewed."
                />
              ) : (
                <div className="d-flex flex-column gap-2">
                  {pending.map((q) => (
                    <Link
                      key={q.id}
                      to={`/app/reviewer/reviews/${q.id}`}
                      className="d-flex align-items-center justify-content-between gap-2 p-2 rounded border text-decoration-none"
                      style={{ borderColor: "var(--pt-border)", color: "inherit" }}
                    >
                      <div className="min-w-0">
                        <div className="font-monospace small text-muted">{q.question_code} · v{q.version_number}</div>
                        <div className="small fw-medium text-truncate">{q.stem_preview || "—"}</div>
                        <div className="pt-caption">Submitted by {q.submitted_by}</div>
                      </div>
                      <span className="btn btn-sm btn-outline-secondary" style={{ fontSize: 12 }}>Open</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="col-12 col-lg-5">
          <div className="pt-card h-100 p-0 overflow-hidden">
            <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--pt-border)" }}>
              <h2 className="pt-section-title mb-0" style={{ fontSize: 17 }}>
                Recently Approved ({approved.length})
              </h2>
            </div>
            <div className="p-3">
              {loading ? (
                <Skeleton width="100%" height={48} />
              ) : approved.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 size={22} aria-hidden="true" />}
                  title="No approved items yet"
                  description="Approved question versions will appear here."
                />
              ) : (
                <div className="d-flex flex-column gap-2">
                  {approved.map((q) => (
                    <div key={q.id} className="pb-2" style={{ borderBottom: "1px solid var(--pt-border)" }}>
                      <div className="font-monospace small text-muted">{q.question_code} · v{q.version_number}</div>
                      <div className="small text-truncate">{q.stem_preview || "—"}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
