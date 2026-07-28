import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { MissionCoverageMap } from "../../components/maps/DomainMaps";
import { workflowService, type MissionWorkspace } from "../../services/workflowService";

const value = (record: Record<string, unknown>, key: string) => String(record[key] ?? "—");

export function MissionWorkspacePage() {
  const params = useParams();
  const location = useLocation();
  const missionId = params.missionId ?? params.id ?? "";
  const [state, setState] = useState<{ data?: MissionWorkspace; error?: string }>({});

  useEffect(() => {
    void workflowService.mission(missionId)
      .then((data) => setState({ data }))
      .catch((error: unknown) => setState({ error: error instanceof Error ? error.message : "Mission unavailable" }));
  }, [missionId]);

  const data = state.data;
  const mission = data?.mission ?? {};
  const site = data?.site ?? {};
  const covered = Number(mission.coverage_completed_ha ?? 0);
  const target = Number(mission.coverage_target_ha ?? 0);
  const coverage = target ? Math.min(100, Math.round(covered / target * 100)) : 0;

  return <div className="page mission-workspace-page">
    <PageHeader
      eyebrow={`${value(site, "name")} · ${value(mission, "mission_code")}`}
      title={value(mission, "title")}
      description={value(mission, "objective")}
      actions={<Link className="button button--primary" to={`/research/missions/${missionId}/results`}>Explore AI results</Link>}
    />
    {(location.state as { createdMissionCode?: string } | null)?.createdMissionCode && <div className="enterprise-success" role="status">
      Mission {(location.state as { createdMissionCode: string }).createdMissionCode} was created and reloaded from Supabase with all assignments.
    </div>}
    {state.error && <section className="enterprise-error"><div><strong>Mission workspace could not be loaded</strong><p>{state.error}</p></div></section>}

    <section className="mission-map-layout">
      <MissionCoverageMap missionId={missionId}/>
      <aside className="panel mission-map-summary">
        <span className="section-kicker">Mission coverage</span>
        <strong className="mission-coverage-number">{coverage}%</strong>
        <div className="dataset-progress"><span style={{ width: `${coverage}%` }}/></div>
        <dl>
          <div><dt>Target area</dt><dd>{target.toFixed(1)} ha</dd></div>
          <div><dt>Covered area</dt><dd>{covered.toFixed(1)} ha</dd></div>
          <div><dt>Flights</dt><dd>{data?.flights.length ?? 0}</dd></div>
          <div><dt>Processing jobs</dt><dd>{data?.processing_jobs.length ?? 0}</dd></div>
          <div><dt>Detected trees</dt><dd>{data?.result_counts.trees ?? 0}</dd></div>
          <div><dt>Validated trees</dt><dd>{data?.result_counts.validated ?? 0}</dd></div>
        </dl>
      </aside>
    </section>

    <section className="enterprise-metric-grid">
      <article className="enterprise-metric-card"><span>Status</span><StatusBadge status={value(mission, "status")}/></article>
      <article className="enterprise-metric-card"><span>Team</span><strong>{data?.team.length ?? 0}</strong><p>Assigned mission members</p></article>
      <article className="enterprise-metric-card"><span>Captured evidence</span><strong>{data?.flights.length ?? 0}</strong><p>Flight sessions in this mission</p></article>
      <article className="enterprise-metric-card"><span>AI result families</span><strong>4</strong><p>Detection, species, height, approximate age</p></article>
    </section>

    <section className="mission-relationship-grid">
      <article className="panel">
        <div className="panel__header"><h3>Accountable team</h3><Link to={`/research/missions/${missionId}/team`}>Manage</Link></div>
        <div className="relationship-list">{data?.team.map((member) => <div key={value(member, "user_id")}><span><strong>{value(member, "name")}</strong><small>{value(member, "role").replaceAll("_", " ")}</small></span></div>)}</div>
      </article>
      <article className="panel">
        <div className="panel__header"><h3>Mission resources</h3><Link to={`/research/missions/${missionId}/resources`}>Manage</Link></div>
        <dl className="resource-summary-list">
          <div><dt>Drones</dt><dd>{data?.resources.drones.map((item) => value(item, "name")).join(", ") || "None"}</dd></div>
          <div><dt>Sensors</dt><dd>{data?.resources.sensors.map((item) => value(item, "name")).join(", ") || "None"}</dd></div>
          <div><dt>Batteries</dt><dd>{data?.resources.batteries.map((item) => value(item, "asset_code")).join(", ") || "None"}</dd></div>
          <div><dt>Monitoring plots</dt><dd>{data?.plots.map((item) => value(item, "plot_code")).join(", ") || "Entire coverage"}</dd></div>
        </dl>
      </article>
    </section>

    <section className="panel">
      <div className="panel__header"><h3>Mission progress</h3></div>
      <div className="status-pipeline" aria-label="Mission progress">
        {["Planned", "Team assigned", "Flights captured", "Reviewed", "Processed", "Results ready"].map((stage, index) =>
          <div className={index <= (data?.processing_jobs.length ? 5 : data?.flights.length ? 2 : 1) ? "complete" : ""} key={stage}><i/><span>{stage}</span></div>)}
      </div>
    </section>

    <section className="panel table-panel">
      <div className="panel__header"><h3>Flight evidence</h3></div>
      <div className="table-scroll"><table><thead><tr><th>Flight</th><th>Status</th><th>Review</th><th>Planned start</th><th>Route</th></tr></thead><tbody>
        {data?.flights.map((flight) => <tr key={value(flight, "flight_session_id")}>
          <td><Link to={`/missions/${missionId}/flights/${value(flight, "flight_session_id")}`}><strong>{value(flight, "sortie_code")}</strong></Link></td>
          <td>{value(flight, "status")}</td><td>{value(flight, "review_status")}</td><td>{value(flight, "planned_start")}</td><td>{flight.planned_route ? "Spatial route saved" : "No planned route"}</td>
        </tr>)}
      </tbody></table></div>
    </section>
  </div>;
}
