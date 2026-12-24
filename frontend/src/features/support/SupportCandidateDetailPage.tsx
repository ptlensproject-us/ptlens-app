import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useToast } from "../../app/ToastContext";
import { Skeleton } from "../../components/ui/Skeleton";
import { extractApiErrorMessage } from "../../services/api";
import { supportService } from "../../services/endpoints";

type DetailTab = "overview" | "payments" | "entitlements" | "attempts" | "notes";

export function SupportCandidateDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();
  const [data, setData] = useState<Awaited<ReturnType<typeof supportService.getCandidate>> | null>(null);
  const [tab, setTab] = useState<DetailTab>("overview");
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState("");
  const [category, setCategory] = useState("PAYMENT_ISSUE");
  const [escalate, setEscalate] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await supportService.getCandidate(id);
      setData(res);
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!id || !note.trim()) return;
    try {
      await supportService.createRequest({
        candidate_id: id,
        category,
        note: note.trim(),
        escalated_to_admin: escalate,
      });
      setNote("");
      setEscalate(false);
      showToast("Support note recorded.", "success");
      await load();
    } catch (err) {
      showToast(extractApiErrorMessage(err), "error");
    }
  }

  if (loading) {
    return (
      <div className="pt-card">
        <Skeleton width="45%" height={26} />
        <div className="mt-3"><Skeleton width="100%" height={120} /></div>
      </div>
    );
  }

  if (!data) return <div className="pt-error-summary">Candidate not found.</div>;

  return (
    <div className="d-flex flex-column" style={{ gap: 20 }}>
      <div className="d-flex align-items-center gap-3">
        <Link to="/app/support/candidates" className="pt-icon-btn" aria-label="Back to candidates">
          <ArrowLeft size={16} aria-hidden="true" />
        </Link>
        <div>
          <h1 className="pt-dashboard-title" style={{ fontSize: 24 }}>{data.name}</h1>
          <p className="pt-caption mb-0">{data.candidate_code} · {data.email}</p>
        </div>
      </div>

      <div className="d-flex flex-wrap gap-2">
        {(["overview", "payments", "entitlements", "attempts", "notes"] as DetailTab[]).map((t) => (
          <button
            key={t}
            type="button"
            className="btn btn-sm"
            style={{
              borderRadius: 999,
              padding: "6px 14px",
              fontSize: 13,
              border: "1px solid var(--pt-border)",
              background: tab === t ? "var(--pt-primary)" : "var(--pt-surface)",
              color: tab === t ? "#fff" : "var(--pt-text-secondary)",
              textTransform: "capitalize",
            }}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="pt-card">
          <dl className="row mb-0" style={{ fontSize: 13.5, rowGap: 10 }}>
            <dt className="col-sm-3 text-muted">Account Status</dt>
            <dd className="col-sm-9 mb-0">{data.is_suspended ? "Suspended" : data.is_active ? "Active" : "Inactive"}</dd>
            <dt className="col-sm-3 text-muted">Email Verification</dt>
            <dd className="col-sm-9 mb-0">{data.is_email_verified ? "Verified" : "Pending"}</dd>
            <dt className="col-sm-3 text-muted">Registered</dt>
            <dd className="col-sm-9 mb-0">{new Date(data.created_at).toLocaleString()}</dd>
            <dt className="col-sm-3 text-muted">Last Login</dt>
            <dd className="col-sm-9 mb-0">{data.last_login ? new Date(data.last_login).toLocaleString() : "Never"}</dd>
            <dt className="col-sm-3 text-muted">Payments / Entitlements / Attempts</dt>
            <dd className="col-sm-9 mb-0">{data.payments.length} / {data.entitlements.length} / {data.attempts.length}</dd>
          </dl>
        </div>
      )}

      {tab === "payments" && (
        <div className="pt-card p-0 overflow-hidden">
          <div className="table-responsive">
            <table className="table mb-0 align-middle">
              <thead>
                <tr style={{ background: "var(--pt-surface-secondary)" }}>
                  <th style={{ padding: "12px 18px", fontSize: 12 }}>Product</th>
                  <th style={{ fontSize: 12 }}>Amount</th>
                  <th style={{ fontSize: 12 }}>Status</th>
                  <th style={{ fontSize: 12 }}>Access Diagnosis</th>
                </tr>
              </thead>
              <tbody>
                {data.payments.length === 0 ? (
                  <tr><td colSpan={4} className="text-center py-4 pt-caption">No payment orders found.</td></tr>
                ) : (
                  data.payments.map((p) => (
                    <tr key={p.id}>
                      <td style={{ padding: "12px 18px", fontSize: 13.5 }}>{p.product_name}</td>
                      <td style={{ fontSize: 13 }}>{p.currency} {p.amount_total}</td>
                      <td style={{ fontSize: 13 }}>{p.status}</td>
                      <td style={{ fontSize: 12.5, color: p.diagnosis.healthy ? "var(--pt-success)" : "var(--pt-danger)" }}>
                        {p.diagnosis.label}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "entitlements" && (
        <div className="pt-card p-0 overflow-hidden">
          <div className="table-responsive">
            <table className="table mb-0 align-middle">
              <thead>
                <tr style={{ background: "var(--pt-surface-secondary)" }}>
                  <th style={{ padding: "12px 18px", fontSize: 12 }}>Assessment</th>
                  <th style={{ fontSize: 12 }}>Source</th>
                  <th style={{ fontSize: 12 }}>Status</th>
                  <th style={{ fontSize: 12 }}>Attempts</th>
                </tr>
              </thead>
              <tbody>
                {data.entitlements.length === 0 ? (
                  <tr><td colSpan={4} className="text-center py-4 pt-caption">No entitlements found.</td></tr>
                ) : (
                  data.entitlements.map((e) => (
                    <tr key={e.id}>
                      <td style={{ padding: "12px 18px", fontSize: 13.5 }}>{e.assessment_title}</td>
                      <td style={{ fontSize: 13 }}>{e.source}</td>
                      <td style={{ fontSize: 13 }}>{e.status}</td>
                      <td style={{ fontSize: 13 }}>{e.permitted_attempts}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "attempts" && (
        <div className="pt-card p-0 overflow-hidden">
          <div className="table-responsive">
            <table className="table mb-0 align-middle">
              <thead>
                <tr style={{ background: "var(--pt-surface-secondary)" }}>
                  <th style={{ padding: "12px 18px", fontSize: 12 }}>Assessment</th>
                  <th style={{ fontSize: 12 }}>Attempt</th>
                  <th style={{ fontSize: 12 }}>Status</th>
                  <th className="text-end" style={{ fontSize: 12, paddingRight: 18 }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {data.attempts.length === 0 ? (
                  <tr><td colSpan={4} className="text-center py-4 pt-caption">No examination attempts found.</td></tr>
                ) : (
                  data.attempts.map((a) => (
                    <tr key={a.id}>
                      <td style={{ padding: "12px 18px", fontSize: 13.5 }}>{a.assessment_title}</td>
                      <td style={{ fontSize: 13 }}>#{a.attempt_number}</td>
                      <td style={{ fontSize: 13 }}>{a.status}</td>
                      <td className="text-end" style={{ paddingRight: 18 }}>
                        <Link to={`/app/support/attempts/${a.id}`} className="btn btn-sm btn-outline-secondary">Inspect</Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "notes" && (
        <div className="d-flex flex-column gap-3">
          <form onSubmit={handleAddNote} className="pt-card d-flex flex-column gap-2">
            <h2 className="pt-section-title mb-0" style={{ fontSize: 16 }}>Log Support Note / Escalate</h2>
            <select className="form-select form-select-sm" style={{ maxWidth: 260 }} value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="ACCOUNT_ACCESS">Account Access</option>
              <option value="PAYMENT_ISSUE">Payment Issue</option>
              <option value="MISSING_ASSESSMENT">Missing Assessment</option>
              <option value="ATTEMPT_INTERRUPTION">Examination Interruption</option>
              <option value="GENERAL">General</option>
            </select>
            <textarea rows={3} className="form-control form-control-sm" placeholder="Describe the issue and findings..." value={note} onChange={(e) => setNote(e.target.value)} />
            <div className="form-check">
              <input id="esc-check" type="checkbox" className="form-check-input" checked={escalate} onChange={(e) => setEscalate(e.target.checked)} />
              <label htmlFor="esc-check" className="form-check-label small">Escalate to Administrator</label>
            </div>
            <div>
              <button type="submit" className="btn btn-sm btn-primary" style={{ background: "var(--pt-primary)", borderColor: "var(--pt-primary)" }}>
                Save Support Note
              </button>
            </div>
          </form>

          <div className="pt-card d-flex flex-column gap-2">
            {data.support_notes.length === 0 ? (
              <p className="pt-caption mb-0">No support notes logged yet.</p>
            ) : (
              data.support_notes.map((n) => (
                <div key={n.id} className="p-2 rounded border" style={{ borderColor: "var(--pt-border)", fontSize: 13 }}>
                  <div className="d-flex justify-content-between fw-semibold">
                    <span>{n.category} {n.escalated_to_admin ? "· Escalated" : ""}</span>
                    <span className="pt-caption">{new Date(n.created_at).toLocaleDateString()}</span>
                  </div>
                  <div>{n.note}</div>
                  <div className="pt-caption">{n.author_email || "Staff"}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
