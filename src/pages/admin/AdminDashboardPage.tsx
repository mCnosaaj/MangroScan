import { ArrowRight, Bot, Database, History, Map, Plane, RefreshCw, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { TablePagination } from "../../components/common/TablePagination";
import { useTablePagination } from "../../hooks/useTablePagination";
import { adminDashboardService, type AdminDashboardSnapshot } from "../../services/adminDashboardService";

function metric(value: number | null, suffix = "") {
  return value === null ? "Not evaluated" : `${(value * 100).toFixed(1)}${suffix}`;
}

function MetricCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <article className="enterprise-metric-card">
    <span>{label}</span><strong>{value}</strong><p>{detail}</p>
  </article>;
}

export function AdminDashboardPage() {
  const [snapshot, setSnapshot] = useState<AdminDashboardSnapshot | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshedAt, setRefreshedAt] = useState<Date | null>(null);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setSnapshot(await adminDashboardService.load()); setRefreshedAt(new Date()); }
    catch { setError("MangroScan could not load the administration health snapshot."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const datasetPagination = useTablePagination(snapshot?.datasetRows ?? []);
  const modelPagination = useTablePagination(snapshot?.modelRows ?? []);

  return <div className="page admin-dashboard">
    <PageHeader
      eyebrow="Administration"
      title="System administration"
      description="Monitor AI readiness, training data quality, model evaluation, and recent security-sensitive activity."
      actions={<div className="admin-refresh">
        <span>{refreshedAt ? `Updated ${refreshedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "Not refreshed"}</span>
        <Button disabled={loading} icon={<RefreshCw size={16}/>} onClick={() => void load()} variant="outline">Refresh</Button>
      </div>}
    />
    {error && <section className="enterprise-error" role="alert"><div><strong>Unable to load system health</strong><p>{error}</p></div><Button onClick={() => void load()} variant="outline">Try again</Button></section>}
    <section aria-label="System health metrics" className="enterprise-metric-grid">
      <MetricCard label="Active AI models" value={loading ? "—" : String(snapshot?.models.active ?? 0)} detail={`${snapshot?.models.deployed ?? 0} deployed · ${snapshot?.models.undeployed ?? 0} need deployment`} />
      <MetricCard label="Dataset readiness" value={loading ? "—" : String(snapshot?.datasets.ready ?? 0)} detail={`${snapshot?.datasets.review ?? 0} need review · ${snapshot?.datasets.blocked ?? 0} blocked`} />
      <MetricCard label="Best model accuracy" value={loading ? "—" : metric(snapshot?.models.bestAccuracy ?? null, "%")} detail={`${snapshot?.models.missingMetrics ?? 0} versions missing evaluation`} />
      <MetricCard label="Recent activity" value={loading ? "—" : String(snapshot?.activity.length ?? 0)} detail="Latest administrative audit events" />
    </section>

    <section className="admin-module-preview" aria-label="Administration module preview">
      <Link className="panel" to="/admin/survey-sites"><Map/><span><strong>Survey management</strong><small>Sites, boundaries, monitoring plots, and live spatial workspaces</small></span><ArrowRight/></Link>
      <Link className="panel" to="/admin/ai-models"><Bot/><span><strong>AI management</strong><small>{snapshot?.models.deployed ?? 0} deployed · {snapshot?.models.undeployed ?? 0} need deployment</small></span><ArrowRight/></Link>
      <Link className="panel" to="/admin/hardware/drones"><Plane/><span><strong>Hardware</strong><small>Drones, sensors, batteries, and calibration evidence</small></span><ArrowRight/></Link>
      <Link className="panel" to="/admin/users"><Users/><span><strong>Access control</strong><small>Account status, role assignments, and permissions</small></span><ArrowRight/></Link>
      <Link className="panel" to="/admin/audit-logs"><History/><span><strong>Audit activity</strong><small>{snapshot?.activity.length ?? 0} recent security-sensitive events</small></span><ArrowRight/></Link>
    </section>

    <div className="admin-dashboard-grid">
      <section className="enterprise-panel admin-dataset-health">
        <header><div><span className="section-kicker">Training pipeline</span><h2>Dataset readiness</h2><p>Review label quality and split safety before training or deployment.</p></div><Link to="/admin/training-datasets">Open datasets <ArrowRight size={15}/></Link></header>
        <div className="enterprise-table-wrap"><table><caption className="sr-only">Training dataset readiness</caption><thead><tr><th>Dataset</th><th>Approved</th><th>Pending</th><th>Split</th><th>Status</th></tr></thead><tbody>
          {datasetPagination.visibleRows.map((row) => <tr key={row.id}><td><strong>{row.name}</strong><small>{row.type} · {row.version}</small></td><td className="numeric">{row.approved}/{row.total}</td><td className="numeric">{row.pending}</td><td><span className="split-line"><i style={{ width: `${row.total ? row.train / row.total * 100 : 0}%` }}/></span><small>{row.train}/{row.validation}/{row.test}</small></td><td><StatusBadge status={row.status}/></td></tr>)}
          {!loading && !snapshot?.datasetRows.length && <tr><td colSpan={5}><EmptyState compact description="Create a dataset to begin readiness tracking." icon={Database} title="No training datasets yet"/></td></tr>}
        </tbody></table></div>
        <TablePagination page={datasetPagination.page} pageSize={datasetPagination.pageSize} total={snapshot?.datasetRows.length ?? 0} onPageChange={datasetPagination.setPage} onPageSizeChange={datasetPagination.setPageSize}/>
      </section>

      <section className="enterprise-panel admin-activity">
        <header><div><span className="section-kicker">Traceability</span><h2>Recent activity</h2></div><Link to="/admin/audit-logs">View audit log</Link></header>
        <div className="activity-feed">{snapshot?.activity.map((item) => <article key={item.id}><span className="activity-dot"/><div><strong>{item.action.replaceAll("_", " ")}</strong><p>{item.module} · {item.record || "system"}</p><small>{new Date(item.at).toLocaleString()} · {item.actor}</small></div></article>)}
        {!loading && !snapshot?.activity.length && <EmptyState compact description="Administrative changes will appear here." title="No recent activity"/>}</div>
      </section>
    </div>

    <section className="enterprise-panel">
      <header><div><span className="section-kicker">Evaluation</span><h2>Model performance</h2><p>Deployed and candidate versions with metrics appropriate to their model type.</p></div><Link to="/admin/ai-models">Manage models <ArrowRight size={15}/></Link></header>
      <div className="enterprise-table-wrap"><table><caption className="sr-only">AI model performance</caption><thead><tr><th>Model</th><th>Version</th><th>State</th><th className="numeric">Accuracy</th><th className="numeric">Precision</th><th className="numeric">Recall</th><th className="numeric">F1 / RMSE</th></tr></thead><tbody>
        {modelPagination.visibleRows.map((row) => <tr key={row.id}><td><strong>{row.model}</strong><small>{row.type}</small></td><td>{row.version}</td><td><StatusBadge status={row.deployed ? "deployed" : "draft"}/></td><td className="numeric">{metric(row.accuracy, "%")}</td><td className="numeric">{metric(row.precision, "%")}</td><td className="numeric">{metric(row.recall, "%")}</td><td className="numeric">{row.f1 !== null ? metric(row.f1, "%") : row.rmse !== null ? row.rmse.toFixed(2) : "Not evaluated"}</td></tr>)}
        {!loading && !snapshot?.modelRows.length && <tr><td colSpan={7}><EmptyState compact description="Register a model and evaluation metrics to populate this view." title="No model versions found"/></td></tr>}
      </tbody></table></div>
      <TablePagination page={modelPagination.page} pageSize={modelPagination.pageSize} total={snapshot?.modelRows.length ?? 0} onPageChange={modelPagination.setPage} onPageSizeChange={modelPagination.setPageSize}/>
    </section>
  </div>;
}
