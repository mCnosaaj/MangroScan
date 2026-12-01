import { RefreshCw, RotateCcw, XCircle } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { aiApi, type ProcessingJobDetail, type ProcessingJobResource } from "../../api/ai";
import { operationsApi } from "../../api/operations";
import { AppFormField, AppTextarea } from "../../components/common/AppForm";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { ViewToggle, useCollectionView } from "../../components/common/ViewToggle";
import { useAuth } from "../../context/AuthContext";
import { formatDateTime } from "../../utils/date";
import { generateUuid } from "../../utils/uuid";

export function ProcessingJobsPage() {
  const { profile } = useAuth();
  const [jobs, setJobs] = useState<ProcessingJobResource[]>([]);
  const [missionCodes, setMissionCodes] = useState(new Map<string, string>());
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [detail, setDetail] = useState<ProcessingJobDetail>();
  const [cancelReason, setCancelReason] = useState("");
  const [retryReason, setRetryReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [view, setView] = useCollectionView("processing-jobs");
  const retryLockRef = useRef(false);
  const formatProcessingError = (failure: unknown, fallback: string) => {
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    const isNetwork = offline || failure instanceof TypeError || (failure instanceof Error && /failed to fetch|network|timed out|offline/i.test(failure.message));
    if (isNetwork) {
      return "Network connection interrupted while communicating with AI processing. Reconnect and refresh or retry to verify the true job status.";
    }
    return failure instanceof Error ? failure.message : fallback;
  };

  const load = useCallback(async () => {
    try {
      const [nextJobs, missions] = await Promise.all([aiApi.listJobs({ per_page: 100 }), operationsApi.listMissions({ per_page: 100 })]);
      setJobs(nextJobs);
      setMissionCodes(new Map(missions.map((mission) => [mission.mission_id, mission.mission_code])));
      setError("");
    } catch (failure) { setError(formatProcessingError(failure, "Processing jobs could not be loaded.")); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const hasActiveJobs = jobs.some((job) => ["pending", "queued", "running"].includes(job.job_status));
  useEffect(() => {
    if (!hasActiveJobs) return;
    const timer = window.setInterval(() => { void load(); }, 10_000);
    return () => window.clearInterval(timer);
  }, [hasActiveJobs, load]);
  const rows = useMemo(() => jobs.filter((job) => !status || job.job_status === status), [jobs, status]);

  const open = async (id: string) => {
    setBusy(id);
    try { setDetail(await aiApi.getJob(id)); setCancelReason(""); setRetryReason(""); } catch (failure) { setError(failure instanceof Error ? failure.message : "Job detail could not be loaded."); } finally { setBusy(""); }
  };
  const retry = async () => {
    if (!detail || retryLockRef.current) return;
    retryLockRef.current = true;
    setBusy("retry");
    setError("");
    try {
      await aiApi.retryJob(detail.job.processing_job_id, retryReason.trim() || undefined, generateUuid());
      setDetail(undefined);
      setRetryReason("");
      await load();
    } catch (failure) { setError(formatProcessingError(failure, "Job retry failed.")); } finally { retryLockRef.current = false; setBusy(""); }
  };
  const cancel = async () => {
    if (!detail) return;
    setBusy("cancel");
    setError("");
    try {
      await aiApi.cancelJob(detail.job.processing_job_id, cancelReason);
      setDetail(undefined);
      setCancelReason("");
      await load();
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Job cancellation failed."); } finally { setBusy(""); }
  };

  const canCancel = Boolean(detail && ["pending", "queued", "running"].includes(detail.job.job_status) && profile?.permissions.includes("processing_jobs.manage"));
  const canRetry = Boolean(detail?.job.job_status === "failed" && profile?.permissions.includes("processing_jobs.create"));

  return <div className="page">
    <PageHeader eyebrow="AI operations" title="Processing jobs" description="Monitor queued automated AI processing, inspect model-run provenance, and retry recoverable failures." actions={<Button icon={<RefreshCw size={16} />} variant="outline" onClick={() => void load()}>Refresh</Button>} />
    {error ? <section className="enterprise-error"><p>{error}</p></section> : null}
    <section className="panel toolbar"><label><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All states</option><option value="queued">Queued</option><option value="running">Running</option><option value="completed">Completed</option><option value="failed">Failed</option></select></label>{hasActiveJobs ? <span>Polling active jobs every 10 seconds</span> : null}<ViewToggle onChange={setView} value={view} /></section>
    {loading && !jobs.length ? <LoadingState label="Loading processing jobs" rows={4} /> : view === "list" ? <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Job</th><th>Mission / flight</th><th>Type</th><th>Status</th><th>Started / completed</th><th>Error</th><th>Action</th></tr></thead><tbody>{rows.map((job) => <tr key={job.processing_job_id}><td><strong>{job.processing_job_id}</strong><small className="table-subtext">Attempt #{job.attempt_number ?? 1} · Created {formatDateTime(job.created_at ?? "")}</small></td><td>{missionCodes.get(job.mission_id) ?? job.mission_id}<small className="table-subtext">{job.flight_session_id ?? "Mission-level"}</small></td><td>{job.job_type.replaceAll("_", " ")}</td><td><StatusBadge status={job.job_status} /></td><td>{formatDateTime(job.started_at ?? "")}<small className="table-subtext">{job.failed_at ? `Failed ${formatDateTime(job.failed_at)}` : formatDateTime(job.completed_at ?? "")}</small></td><td>{job.error_message ?? "—"}</td><td><Button loading={busy === job.processing_job_id} size="sm" variant="outline" onClick={() => void open(job.processing_job_id)}>Inspect</Button></td></tr>)}{!rows.length ? <tr><td colSpan={7}><EmptyState compact title="No processing jobs match this view" /></td></tr> : null}</tbody></table></div></section> : rows.length ? <section className="collection-grid" aria-label="Processing jobs grid">
      {rows.map((job) => <article className="collection-card collection-card--job" key={job.processing_job_id}>
        <div className="collection-card__header"><div><span className="collection-card__code">{job.job_type.replaceAll("_", " ")} · Attempt #{job.attempt_number ?? 1}</span><h2>{job.processing_job_id}</h2></div><StatusBadge status={job.job_status} /></div>
        <p className="collection-card__summary">{missionCodes.get(job.mission_id) ?? job.mission_id} · {job.flight_session_id ?? "Mission-level"}</p>
        <dl className="collection-card__facts"><div><dt>Created</dt><dd>{formatDateTime(job.created_at ?? "")}</dd></div><div><dt>Started</dt><dd>{formatDateTime(job.started_at ?? "")}</dd></div><div><dt>{job.failed_at ? "Failed at" : "Completed"}</dt><dd>{formatDateTime(job.failed_at ?? job.completed_at ?? "")}</dd></div>{job.error_message ? <div><dt>Error</dt><dd>{job.error_message}</dd></div> : null}</dl>
        <div className="collection-card__footer"><Button loading={busy === job.processing_job_id} size="sm" variant="outline" onClick={() => void open(job.processing_job_id)}>Inspect</Button></div>
      </article>)}
    </section> : <EmptyState description="Clear the status filter to inspect the complete queue." title="No processing jobs match this view" />}
    <Modal open={Boolean(detail)} onClose={() => { if (!busy) { setDetail(undefined); setCancelReason(""); setRetryReason(""); } }} title={detail ? `Job ${detail.job.processing_job_id}` : "Job detail"} footer={canCancel || canRetry ? <>{canCancel ? <Button disabled={busy === "cancel"} icon={<XCircle size={16} />} loading={busy === "cancel"} onClick={() => void cancel()} variant="danger">Cancel active job</Button> : null}{canRetry ? <Button disabled={busy === "retry"} icon={<RotateCcw size={16} />} loading={busy === "retry"} onClick={() => void retry()}>Retry failed job</Button> : null}</> : undefined}>
      {detail ? <><dl className="resource-summary-list"><div><dt>Status</dt><dd><StatusBadge status={detail.job.job_status} /></dd></div><div><dt>Attempt</dt><dd>#{detail.job.attempt_number ?? 1}</dd></div><div><dt>Type</dt><dd>{detail.job.job_type}</dd></div><div><dt>Mission</dt><dd>{missionCodes.get(detail.job.mission_id) ?? detail.job.mission_id}</dd></div><div><dt>Model runs</dt><dd>{detail.model_runs.length}</dd></div><div><dt>Failed at</dt><dd>{detail.job.failed_at ? formatDateTime(detail.job.failed_at) : "—"}</dd></div><div><dt>Error</dt><dd>{detail.job.error_message ?? "—"}</dd></div></dl>{canCancel ? <AppFormField htmlFor="job-cancel-reason" label="Cancellation reason" optional helperText="Recorded with the cancellation when supplied."><AppTextarea id="job-cancel-reason" maxLength={500} onChange={(event) => setCancelReason(event.target.value)} placeholder="Why is this job no longer needed?" rows={3} value={cancelReason} /></AppFormField> : null}{canRetry ? <AppFormField htmlFor="job-retry-reason" label="Retry notes" optional helperText="Recorded in the retry job attempt history."><AppTextarea id="job-retry-reason" maxLength={500} onChange={(event) => setRetryReason(event.target.value)} placeholder="Reason for retrying this failed analysis job" rows={2} value={retryReason} /></AppFormField> : null}<pre className="code-block">{JSON.stringify(detail.output_summary ?? {}, null, 2)}</pre></> : null}
    </Modal>
  </div>;
}
