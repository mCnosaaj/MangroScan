import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Plus } from "lucide-react";
import { PageHeader } from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { APP_ROLE } from "../../lib/authz";
import { supabase } from "../../services/supabaseClient";

interface Row {
  mission_id: string;
  mission_code: string;
  title: string;
  objective: string;
  status: string;
  planned_start: string;
  coverage_target_ha: number | null;
  survey_sites: { name?: string } | null;
}

export function MissionIndexPage() {
  const { profile } = useAuth();
  const location = useLocation();
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    void supabase
      .from("survey_missions")
      .select("mission_id,mission_code,title,objective,status,planned_start,coverage_target_ha,survey_sites(name)")
      .order("planned_start", { ascending: false })
      .then(({ data, error: loadError }) => loadError
        ? setError(loadError.message)
        : setRows((data ?? []) as unknown as Row[]));
  }, []);

  const operator = profile?.role === APP_ROLE.droneOperator;
  const resourceView = location.pathname.endsWith("/resources");
  const flightView = location.pathname.endsWith("/flight-progress");
  const title = operator
    ? "Assigned Missions"
    : resourceView
      ? "Team & Resources"
      : flightView
        ? "Flight Progress"
        : "Survey Missions";
  const description = operator
    ? "Only missions assigned to this Drone Operator are visible."
    : resourceView
      ? "Open a mission to inspect its accountable team, drone, sensors, batteries, and planned sorties."
      : flightView
        ? "Open mission workspaces to monitor planned sorties, review state, processing readiness, and completed coverage."
        : "Plan resources and open mission-scoped flights, data, processing, results, validation, and reports.";

  return <div className="page">
    <PageHeader
      actions={!operator ? <Link className="button button--primary" to="/research/missions/new"><Plus size={16}/> Create Mission</Link> : undefined}
      description={description}
      eyebrow={operator ? "Assigned operations" : "Mission Management"}
      title={title}
    />
    {error && <div className="enterprise-error" role="alert"><strong>Missions could not be loaded</strong><p>{error}</p></div>}
    <section className="panel table-panel">
      <div className="table-scroll">
        <table>
          <thead><tr><th>Mission</th><th>Site</th><th>Planned start</th><th>Coverage</th><th>Status</th></tr></thead>
          <tbody>{rows.map((mission) => <tr key={mission.mission_id}>
            <td><Link to={`${operator ? "/operator" : "/research"}/missions/${mission.mission_id}`}><strong>{mission.title}</strong><small className="table-subtext">{mission.mission_code} · {mission.objective}</small></Link></td>
            <td>{mission.survey_sites?.name ?? "—"}</td>
            <td>{new Date(mission.planned_start).toLocaleString()}</td>
            <td>{mission.coverage_target_ha ?? 0} ha</td>
            <td>{mission.status.replaceAll("_", " ")}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {!rows.length && !error && <div className="contextual-empty"><strong>No missions are visible</strong><p>Create a survey mission after registering a site boundary and monitoring plots.</p></div>}
    </section>
  </div>;
}
