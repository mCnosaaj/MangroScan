import { Eye, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApprovalDetailDialog } from "../../components/approvals/ApprovalDetailDialog";
import { Button } from "../../components/common/Button";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { useApp } from "../../context/AppContext";
import {
  operationalLifecycleService,
  type ApprovalDecision,
  type ApprovalDetail,
  type ApprovalQueueItem,
  type OperationalDashboard,
} from "../../services/operationalLifecycleService";
import { formatDateTime } from "../../utils/date";

const text = (record: Record<string, unknown> | undefined, key: string, fallback = "—") =>
  String(record?.[key] ?? fallback);

export function ValidationDashboardPage() {
  const { showToast } = useApp();
  const [data, setData] = useState<OperationalDashboard | null>(null);
  const [detail, setDetail] = useState<ApprovalDetail | null>(null);
  const [error, setError] = useState("");
  const [decisionError, setDecisionError] = useState("");
  const [loading, setLoading] = useState(true);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await operationalLifecycleService.dashboard());
      setError("");
      setStale(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The lifecycle dashboard is unavailable.");
      setStale(Boolean(data));
    } finally {
      setLoading(false);
    }
  }, [data]);

  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const open = async (item: ApprovalQueueItem) => {
    setBusy(true);
    setDecisionError("");
    try {
      setDetail(await operationalLifecycleService.approvalDetail(item.entity_type, item.entity_id));
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : "Approval detail could not be loaded.";
      setError(message);
      showToast(message, "error");
    } finally {
      setBusy(false);
    }
  };

  const decide = async (decision: ApprovalDecision, notes: string) => {
    if (!detail) return;
    const entity = detail.entity;
    setBusy(true);
    setDecisionError("");
    try {
      const id = text(entity, detail.entity_type === "mission" ? "mission_id" : "flight_session_id");
      const revision = Number(entity.revision ?? 1);
      if (detail.entity_type === "mission") {
        await operationalLifecycleService.reviewMission(id, decision, notes, revision);
      } else {
        await operationalLifecycleService.reviewFlight(id, decision, notes, revision);
      }
      const subject = detail.entity_type === "mission" ? "Mission" : "Flight";
      showToast(
        decision === "approved"
          ? `${subject} approved.`
          : decision === "rejected"
            ? `${subject} rejected.`
            : "Change request sent.",
      );
      setDetail(null);
      await load();
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : "Approval decision failed.";
      setDecisionError(message);
      showToast(message, "error");
    } finally {
      setBusy(false);
    }
  };

  const metrics = data?.metrics;
  const approvals = [...(data?.mission_approvals ?? []), ...(data?.flight_approvals ?? [])];

  return (
    <div className="page validation-dashboard-page">
      <PageHeader
        actions={<Button icon={<RefreshCw size={16}/>} loading={loading && Boolean(data)} onClick={() => void load()} variant="outline">Refresh</Button>}
        description="Review submitted mission and flight plans, then continue to ground-truth validation only when processed AI results are available."
        eyebrow="Environmental Specialist · operational lifecycle"
        title="Approval & Validation Dashboard"
      />

      {error ? (
        <section className="enterprise-error">
          <div>
            <strong>{stale ? "Showing previously loaded lifecycle data" : "Lifecycle dashboard unavailable"}</strong>
            <p>{error}</p>
          </div>
          <Button onClick={() => void load()} variant="outline">Retry</Button>
        </section>
      ) : null}

      {loading && !data ? <ApprovalDashboardSkeleton /> : null}

      {data ? (
        <>
          <section className="enterprise-metric-grid approval-metric-grid">
            <Metric detail="Submitted mission revisions" label="Mission approvals" tone="amber" value={metrics?.pending_mission_approvals}/>
            <Metric detail="Separately submitted flights" label="Flight approvals" tone="blue" value={metrics?.pending_flight_approvals}/>
            <Metric detail={`${metrics?.approved_upcoming_flights ?? 0} approved upcoming`} label="Downloadable" tone="green" value={metrics?.downloadable_flights}/>
            <Metric detail={`${metrics?.completed_flights ?? 0} completed flights`} label="In progress" tone="teal" value={metrics?.flights_in_progress}/>
            <Metric detail={`${metrics?.assets_ready_for_processing ?? 0} ready for processing`} label="Uploaded assets" tone="blue" value={metrics?.uploaded_assets}/>
            <Metric detail={`${metrics?.recently_validated ?? 0} validated in 30 days`} label="Awaiting validation" tone="purple" value={metrics?.results_awaiting_validation}/>
          </section>

          <section className="panel table-panel">
            <div className="panel__header">
              <div>
                <span className="section-kicker">Mission and flight decisions remain separate</span>
                <h2>Approval work queue</h2>
              </div>
            </div>
            <div className="table-scroll">
              <table>
                <thead><tr><th>Type / code</th><th>Site</th><th>Objective</th><th>Submitted</th><th>Revision</th><th>Action</th></tr></thead>
                <tbody>
                  {approvals.map((item) => (
                    <tr key={`${item.entity_type}-${item.entity_id}`}>
                      <td><strong>{item.code}</strong><small className="table-subtext">{item.entity_type} · {item.submitter}</small></td>
                      <td>{item.site_name}</td>
                      <td className="approval-objective-cell">{item.objective}</td>
                      <td>{formatDateTime(item.submitted_at)}</td>
                      <td>r{item.revision}</td>
                      <td><div className="table-actions"><Button disabled={busy} icon={<Eye size={15}/>} onClick={() => void open(item)} size="sm" variant="outline">Review details</Button></div></td>
                    </tr>
                  ))}
                  {!approvals.length ? (
                    <tr><td colSpan={6}><div className="table-empty"><strong>No approvals await review</strong><span>New mission and flight submissions will appear here.</span></div></td></tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel table-panel">
            <div className="panel__header">
              <div>
                <span className="section-kicker">Shared canonical AI records</span>
                <h2>Processed results awaiting ground-truth validation</h2>
              </div>
              <Link to="/environment/validation">All validation sessions</Link>
            </div>
            <div className="table-scroll">
              <table>
                <thead><tr><th>Mission / flight</th><th>Source media</th><th>Capability</th><th>Insights</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {data.validation_queue.map((item) => (
                    <tr key={item.validation_session_id}>
                      <td><strong>{item.mission_code}</strong><small className="table-subtext">{item.flight_code}</small></td>
                      <td><span className="table-filename" title={item.file_name}>{item.file_name}</span><small className="table-subtext">{formatDateTime(item.processed_at)}</small></td>
                      <td>{item.capability?.replaceAll("_", " ")}</td>
                      <td>{item.tree_count} detections<small className="table-subtext">{item.low_confidence_count} low-confidence · {item.processing_time_ms ?? "—"} ms</small></td>
                      <td><StatusBadge status={item.validation_state}/></td>
                      <td><Link className="button button--outline button--sm" to={`/environment/validation/${item.validation_session_id}`}>Open validation</Link></td>
                    </tr>
                  ))}
                  {!data.validation_queue.length ? (
                    <tr><td colSpan={6}><div className="table-empty"><strong>No processed results await validation</strong><span>Successful Researcher processing will create validation tasks here.</span></div></td></tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel__header"><div><span className="section-kicker">Completed evidence</span><h2>Recent validated insights</h2></div></div>
            <div className="relationship-list">
              {data.recent_validations.map((item) => (
                <div key={text(item, "validation_session_id")}>
                  <span>
                    <strong>{text(item, "mission_code")} · {text(item, "flight_code")}</strong>
                    <small>{text(item, "validation_state")} · {text(item, "validator")} · {formatDateTime(text(item, "completed_at", ""))}</small>
                  </span>
                </div>
              ))}
              {!data.recent_validations.length ? <div><span><strong>No recently completed validations</strong><small>Validated and corrected result sets will be retained here.</small></span></div> : null}
            </div>
          </section>
        </>
      ) : null}

      <ApprovalDetailDialog
        busy={busy}
        detail={detail}
        error={decisionError}
        onClose={() => { if (!busy) setDetail(null); }}
        onDecision={decide}
      />
    </div>
  );
}

function Metric({
  detail,
  label,
  tone,
  value,
}: {
  detail: string;
  label: string;
  tone: "green" | "amber" | "blue" | "teal" | "purple";
  value?: number;
}) {
  return (
    <article className={`enterprise-metric-card enterprise-metric-card--${tone}`}>
      <span>{label}</span><strong>{value ?? 0}</strong><p>{detail}</p>
    </article>
  );
}

function ApprovalDashboardSkeleton() {
  return (
    <section aria-label="Loading approval and validation dashboard" className="approval-dashboard-skeleton" role="status">
      {[0, 1, 2, 3].map((item) => <span key={item}><i/><b/><em/></span>)}
    </section>
  );
}
