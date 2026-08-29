import { AlertTriangle, ClipboardCheck, RefreshCw, Trees } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { DashboardOverviewResource } from "../../api/dashboard";
import { Button } from "../../components/common/Button";
import { LoadingState } from "../../components/common/LoadingState";
import { PageHeader } from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { APP_ROLE } from "../../lib/authz";
import { getRoleDashboardSummary } from "../../services/dashboardSummaryService";

function Metric({ label, value, detail }: { label: string; value: number | string; detail: string }) {
  return <article className="enterprise-metric-card"><span>{label}</span><strong>{value}</strong><p>{detail}</p></article>;
}

export function RoleDashboardPage() {
  const { profile } = useAuth();
  const [data, setData] = useState<DashboardOverviewResource | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setData(await getRoleDashboardSummary()); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Dashboard data is unavailable."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const operator = profile?.role === APP_ROLE.droneOperator;
  const specialist = profile?.role === APP_ROLE.environmentalSpecialist;
  const validationRate = data?.trees.total ? Math.round(data.trees.validated / data.trees.total * 100) : 0;
  const activeJobs = (data?.processing.queued ?? 0) + (data?.processing.running ?? 0);

  return <div className={`page role-dashboard ${operator ? "role-dashboard--operator" : ""}`}>
    <PageHeader
      eyebrow={operator ? "Assigned result scope" : "Mission-linked overview"}
      title={operator ? "Mission results overview" : specialist ? "Environmental dashboard" : "Research dashboard"}
      description={operator ? "A server-scoped view of result evidence for missions assigned to or piloted by you." : specialist ? "Review mission progress, canonical ecological evidence, validation activity, and processing health in your authorized scope." : "Track mission progress, canonical tree results, validation evidence, and processing health across your organization."}
      actions={<Button disabled={loading} icon={<RefreshCw size={16}/>} onClick={() => void load()} variant="outline">Refresh</Button>}
    />
    {error ? <section className="enterprise-error" role="alert"><div><strong>Dashboard data could not be loaded</strong><p>{error} Check the selected scope or try refreshing the dashboard.</p></div></section> : null}
    {loading && !data ? <LoadingState label="Loading dashboard evidence" rows={5}/> : null}
    {data ? <>
      <section aria-label="Evidence overview" className="enterprise-metric-grid">
        <Metric label="Visible missions" value={data.missions.total} detail={`${data.missions.by_status.in_progress} in progress · ${data.missions.by_status.completed} completed`}/>
        <Metric label="Canonical trees" value={data.trees.total.toLocaleString()} detail={`${data.trees.validated.toLocaleString()} validated · ${data.trees.rejected.toLocaleString()} rejected`}/>
        <Metric label="Species observed" value={data.species.distinct} detail="Distinct final species in current scope"/>
        <Metric label="Open validation" value={data.validation.open_sessions} detail={`${data.validation.ground_truth_records} ground-truth records`}/>
        <Metric label="Processing active" value={activeJobs} detail={`${data.processing.completed} completed · ${data.processing.failed} failed`}/>
      </section>
      <section className="dashboard-preview-grid dashboard-preview-grid--three">
        <article className="panel dashboard-result-preview"><header><span className="section-kicker">Mission state</span><Trees size={19}/></header><h2>{data.missions.by_status.in_progress} active missions</h2><p>{data.missions.by_status.planned} planned · {data.missions.by_status.cancelled} cancelled · {data.missions.by_status.failed} failed</p></article>
        <article className="panel dashboard-result-preview"><header><span className="section-kicker">Validation progress</span><ClipboardCheck size={19}/></header><h2>{validationRate}% validated</h2><p>{data.trees.unvalidated.toLocaleString()} tree observations remain unvalidated</p><small>{data.validation.completed_sessions} completed sessions from {data.validation.sessions} total</small></article>
        <article className="panel dashboard-result-preview"><header><span className="section-kicker">Processing health</span><AlertTriangle size={19}/></header><h2>{data.processing.jobs} jobs in scope</h2><p>{data.processing.queued} queued · {data.processing.running} running</p><small>{data.processing.cancelled} cancelled · {data.processing.failed} failed</small></article>
      </section>
    </> : null}
  </div>;
}
