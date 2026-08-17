import { AlertTriangle, ArrowRight, BatteryCharging, ClipboardCheck, FileOutput, Map, Plane, Trees } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { APP_ROLE } from "../../lib/authz";
import { getRoleDashboardSummary, type RoleDashboardSummary } from "../../services/dashboardSummaryService";

function Metric({ label, value, detail }: { label: string; value: number | string; detail: string }) {
  return <article className="enterprise-metric-card"><span>{label}</span><strong>{value}</strong><p>{detail}</p></article>;
}

export function RoleDashboardPage() {
  const { profile } = useAuth();
  const [data, setData] = useState<RoleDashboardSummary | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { void getRoleDashboardSummary().then(setData).catch((failure: unknown) => setError(failure instanceof Error ? failure.message : "Dashboard unavailable")); }, []);

  const operator = profile?.role === APP_ROLE.droneOperator;
  const title = operator ? "Flight Operations Dashboard" : "Research Intelligence Dashboard";
  const description = operator
    ? "A mobile-first view of assigned missions, flight readiness, recapture work, equipment, uploads, and submissions."
    : "Survey sites, mission progress, spatial AI results, validation evidence, reports, and sharing in one operational view.";
  const reviewed = (data?.flights.approved ?? 0) + (data?.flights.recapture ?? 0);
  const validationRate = data?.results.trees ? Math.round(data.results.validated / data.results.trees * 100) : 0;

  return <div className={`page role-dashboard ${operator ? "role-dashboard--operator" : ""}`}>
    <PageHeader eyebrow={operator ? "Drone operator" : "Researcher"} title={title} description={description}/>
    {error && <section className="enterprise-error"><div><strong>Dashboard data could not be loaded</strong><p>{error}</p></div></section>}
    <section className="enterprise-metric-grid">
      <Metric label={operator ? "Assigned mission scope" : "Active survey sites"} value={data?.sites ?? "—"} detail={operator ? "Sites linked to visible assignments" : "PostGIS-enabled survey workspaces"}/>
      <Metric label={operator ? "Upcoming flights" : "Survey missions"} value={data?.flights.planned ?? "—"} detail={`${data?.missions ?? 0} visible missions`}/>
      <Metric label="Pending review" value={data?.flights.pending_review ?? "—"} detail={`${reviewed} reviewed flight sessions`}/>
      <Metric label="Needs recapture" value={data?.flights.recapture ?? "—"} detail="Actionable quality decisions"/>
    </section>

    <section className="dashboard-preview-grid">
      <article className="panel dashboard-map-preview">
        <header><span className="section-kicker">{operator ? "Mission snapshot" : "Survey snapshot"}</span><Map size={19}/></header>
        <img className="dashboard-hero-image" src="/images/hero-research.svg" alt="Survey preview"/>
        <h2>{data?.sites ?? 0} spatial workspaces</h2>
        <p>{operator ? "Open an assigned mission to view its boundary, sortie routes, waypoints, and recapture areas." : "Open a survey site for live boundaries, monitoring plots, flights, tree results, and validation points."}</p>
        <Link to={operator ? "/operator/missions" : "/research/sites"}>Open spatial workspaces <ArrowRight size={15}/></Link>
      </article>

      <article className="panel dashboard-pipeline-preview">
        <header><span className="section-kicker">Flight progress</span><Plane size={19}/></header>
        <h2>Sortie readiness & review</h2>
        <div className="dashboard-pipeline-bars">
          {[["Planned", data?.flights.planned ?? 0], ["Pending review", data?.flights.pending_review ?? 0], ["Approved", data?.flights.approved ?? 0], ["Recapture", data?.flights.recapture ?? 0]].map(([label, count]) =>
            <div key={String(label)}><span>{label}</span><i><b style={{ width: `${Math.min(100, Number(count) * 16)}%` }}/></i><strong>{count}</strong></div>)}
        </div>
        <Link to={operator ? "/operator/flights" : "/research/missions"}>View flight workflow <ArrowRight size={15}/></Link>
      </article>
    </section>

    {!operator && <section className="dashboard-preview-grid dashboard-preview-grid--three">
      <article className="panel dashboard-result-preview"><header><span className="section-kicker">AI results</span><Trees size={19}/></header><h2>{data?.results.trees ?? 0} detections</h2><p>detected tree observations</p><div className="confidence-stack"><i style={{ width: `${100 - Math.min(100, (data?.results.low_confidence ?? 0) * 4)}%` }}/><i className="low" style={{ width: `${Math.min(100, (data?.results.low_confidence ?? 0) * 4)}%` }}/></div><small>{data?.results.low_confidence ?? 0} low-confidence records</small></article>
      <article className="panel dashboard-result-preview"><header><span className="section-kicker">Validation progress</span><ClipboardCheck size={19}/></header><h2>{validationRate}% validated</h2><p>tree observations validated</p><div className="mini-donut" style={{ "--donut": `${validationRate}%` } as CSSProperties}><strong>{data?.validation.matches ?? 0}</strong><span>matches</span></div></article>
      <article className="panel dashboard-result-preview"><header><span className="section-kicker">Reports and sharing</span><FileOutput size={19}/></header><h2>{data?.reports ?? 0} reports</h2><p>generated reports available</p><Link to="/research/reports">Open reports <ArrowRight size={15}/></Link><Link to="/research/share-links">Manage share links <ArrowRight size={15}/></Link></article>
    </section>}

    {operator && <section className="operator-action-grid">
      <Link className="panel" to="/operator/missions"><Plane/><strong>Assigned missions</strong><span>Open mission plans and flight routes</span></Link>
      <Link className="panel" to="/operator/recapture"><AlertTriangle/><strong>Recapture requests</strong><span>{data?.flights.recapture ?? 0} flights need attention</span></Link>
      <Link className="panel" to="/operator/flights"><BatteryCharging/><strong>Equipment and checklists</strong><span>{data?.hardware.drones ?? 0} drones · {data?.hardware.batteries ?? 0} batteries visible</span></Link>
    </section>}
  </div>;
}
