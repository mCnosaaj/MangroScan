import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AppToolbar } from "../../components/common/AppToolbar";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { ViewToggle, useCollectionView } from "../../components/common/ViewToggle";
import { useAuth } from "../../context/AuthContext";
import { APP_ROLE } from "../../lib/authz";
import { loadMissionDirectory, type MissionDirectoryRow } from "../../services/missionDirectoryService";

export function MissionIndexPage() {
  const { profile } = useAuth();
  const location = useLocation();
  const [rows, setRows] = useState<MissionDirectoryRow[]>([]);
  const [siteLookupUnavailable, setSiteLookupUnavailable] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [view, setView] = useCollectionView("missions");

  useEffect(() => {
    void loadMissionDirectory(profile?.permissions ?? []).then((result) => {
      setRows(result.rows);
      setSiteLookupUnavailable(result.siteLookup === "unavailable");
    }).catch((failure) => setError(failure instanceof Error ? failure.message : "Missions could not be loaded."))
      .finally(() => setLoading(false));
  }, [profile?.permissions]);

  const operator = profile?.role === APP_ROLE.droneOperator;
  const specialist = profile?.role === APP_ROLE.environmentalSpecialist;
  const resourceView = location.pathname.endsWith("/resources");
  const flightView = location.pathname.endsWith("/flight-progress");
  const title = operator ? "Assigned Missions" : specialist ? "Mission context" : resourceView ? "Team & Resources" : flightView ? "Flight Progress" : "Survey Missions";
  const description = operator
    ? "Missions visible to this authenticated identity."
    : specialist
      ? "Open mission, flight, capture, result, and validation evidence without exposing planning controls."
    : resourceView
      ? "Open a mission to inspect its team and sorties."
      : flightView
        ? "Open mission workspaces to monitor sorties and completed coverage."
        : "Plan and open mission-scoped flights, data, processing, results, validation, and reports.";
  const rolePrefix = operator ? "/operator" : specialist ? "/environment" : "/research";
  const missionPath = (id: string) => `${rolePrefix}/missions/${id}`;

  return <div className="page">
    <PageHeader
      actions={!operator && profile?.permissions.includes("missions.create")
        ? <Link className="button button--primary" to="/research/missions/new"><Plus size={16} /> Create Mission</Link>
        : undefined}
      description={description}
      eyebrow={operator ? "Assigned operations" : specialist ? "Read-only mission evidence" : "Mission management"}
      title={title}
    />
    <AppToolbar actions={<ViewToggle onChange={setView} value={view} />} aria-label="Mission display controls" />
    {siteLookupUnavailable ? <div className="prototype-warning" role="status"><strong>Site names are temporarily unavailable.</strong> Mission records remain available by their linked site identifiers.</div> : null}
    {error ? <div className="enterprise-error" role="alert"><strong>Missions could not be loaded</strong><p>{error}</p></div> : null}
    {loading ? <LoadingState label="Loading visible missions" rows={4}/> : view === "list" ? <section className="panel table-panel">
      <div className="table-scroll"><table><thead><tr><th>Mission</th><th>Site</th><th>Planned start</th><th>Coverage</th><th>Status</th></tr></thead><tbody>
        {rows.map((mission) => <tr key={mission.mission_id}>
          <td><Link to={missionPath(mission.mission_id)}><strong>{mission.mission_title}</strong><small className="table-subtext">{mission.mission_code} · {mission.mission_objective}</small></Link></td>
          <td>{mission.site_name ?? "Linked site"}<small className="table-subtext">{mission.site_name ? mission.site_id : `ID ${mission.site_id}`}</small></td>
          <td>{mission.planned_start_at ? new Date(mission.planned_start_at).toLocaleString() : "—"}</td>
          <td>{mission.coverage_target_hectares ?? 0} ha</td>
          <td><StatusBadge status={mission.status} /></td>
        </tr>)}
      </tbody></table></div>
      {!rows.length && !error ? <EmptyState description={specialist ? "No mission context is currently visible to your account." : "Create a survey mission after registering a site."} title="No missions are visible"/> : null}
    </section> : rows.length ? <section className="collection-grid" aria-label="Missions grid">
      {rows.map((mission) => <article className="collection-card collection-card--mission" key={mission.mission_id}>
        <div className="collection-card__header"><div><span className="collection-card__code">{mission.mission_code}</span><h2>{mission.mission_title}</h2></div><StatusBadge status={mission.status} /></div>
        <p className="collection-card__summary">{mission.mission_objective}</p>
        <dl className="collection-card__facts"><div><dt>Survey site</dt><dd>{mission.site_name ?? mission.site_id}</dd></div><div><dt>Planned start</dt><dd>{mission.planned_start_at ? new Date(mission.planned_start_at).toLocaleString() : "—"}</dd></div><div><dt>Coverage</dt><dd>{mission.coverage_target_hectares ?? 0} ha</dd></div></dl>
        <div className="collection-card__footer"><Link className="button button--outline button--sm" to={missionPath(mission.mission_id)}>Open mission</Link></div>
      </article>)}
    </section> : !error ? <EmptyState description={specialist ? "No mission context is currently visible to your account." : "Create a survey mission after registering a site."} title="No missions are visible"/> : null}
  </div>;
}
