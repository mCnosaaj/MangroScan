import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { hardwareApi } from "../../api/hardware";
import { mediaApi } from "../../api/media";
import { operationsApi } from "../../api/operations";
import { surveyPlanningApi } from "../../api/surveyPlanning";
import { StartUploadModal } from "../../components/captured/StartUploadModal";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { PageHeader } from "../../components/common/PageHeader";
import { MarkdownContent } from "../../components/common/RichTextEditor";
import { StatusBadge } from "../../components/common/StatusBadge";
import { SpatialWorkspaceMap, type SpatialLayer } from "../../components/maps/SpatialWorkspaceMap";
import { useAuth } from "../../context/AuthContext";
import { formatDateTime } from "../../utils/date";
import "../../styles/operator-workspace.css";

const missionOrder: Record<string, number> = { in_progress: 0, approved: 1, planned: 2 };
const flightOrder: Record<string, number> = { flying: 0, planned: 1, completed: 2 };

export function OperatorDashboardPage() {
  const { profile } = useAuth();
  const [missionId, setMissionId] = useState("");
  const [flightId, setFlightId] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const permissions = profile?.permissions ?? [];
  const scope = ["operator-workspace", profile?.id];
  const missionsQuery = useQuery({
    queryKey: [...scope, "missions"],
    queryFn: () => operationsApi.listMissions({ per_page: 100 }),
    enabled: permissions.includes("missions.read"),
    select: (records) => [...records].sort((a, b) => (missionOrder[a.status] ?? 3) - (missionOrder[b.status] ?? 3)
      || (a.planned_start_at ?? "").localeCompare(b.planned_start_at ?? "")),
  });
  const missions = missionsQuery.data ?? [];
  const mission = missions.find((candidate) => candidate.mission_id === missionId) ?? missions[0];

  const site = useQuery({
    queryKey: [...scope, "site", mission?.site_id],
    queryFn: () => surveyPlanningApi.getSite(mission.site_id, { include: "boundaries" }),
    enabled: Boolean(mission && permissions.includes("sites.read")),
  });
  const flightsQuery = useQuery({
    queryKey: [...scope, "flights", mission?.mission_id],
    queryFn: () => operationsApi.listFlights(mission.mission_id, { per_page: 100 }),
    enabled: Boolean(mission && permissions.includes("flights.read")),
    select: (records) => [...records].sort((a, b) => (flightOrder[a.status] ?? 3) - (flightOrder[b.status] ?? 3)),
  });
  const flights = flightsQuery.data ?? [];
  const flight = flights.find((candidate) => candidate.flight_session_id === flightId) ?? flights[0];
  const detail = useQuery({
    queryKey: [...scope, "flight", flight?.flight_session_id],
    queryFn: () => operationsApi.getFlight(flight.flight_session_id),
    enabled: Boolean(flight && permissions.includes("flights.read")),
  });
  const aircraft = useQuery({
    queryKey: [...scope, "aircraft", flight?.drone_id],
    queryFn: () => hardwareApi.getDrone(flight.drone_id),
    enabled: Boolean(flight && permissions.includes("drones.read")),
  });
  const captures = useQuery({
    queryKey: [...scope, "captures", flight?.flight_session_id],
    queryFn: () => mediaApi.listMedia(flight.flight_session_id, { per_page: 20 }),
    enabled: Boolean(flight && permissions.includes("media.read")),
  });

  const coverage = mission?.planned_coverage;
  const mapLayers = useMemo<SpatialLayer[]>(() => {
    const boundaries = site.data?.site.boundaries ?? [];
    return [
    { id: "mission", label: "Planned coverage", features: coverage ? [{ type: "Feature", geometry: coverage, properties: { name: "Planned coverage" } }] : [] },
    { id: "main", label: "Survey boundary", features: boundaries.filter((boundary) => boundary.boundary_type === "survey_area")
      .map((boundary) => ({ type: "Feature", geometry: boundary.boundary_geom, properties: { name: boundary.boundary_name } })) },
    { id: "exclusion", label: "Recorded no-fly zones", features: boundaries.filter((boundary) => boundary.boundary_type === "no_fly_zone")
      .map((boundary) => ({ type: "Feature", geometry: boundary.boundary_geom, properties: { name: boundary.boundary_name } })) },
    ];
  }, [coverage, site.data?.site.boundaries]);
  const flightPath = flight ? `/missions/${flight.mission_id}/flights/${flight.flight_session_id}` : "";
  const preflight = detail.data?.checklists.filter((checklist) => checklist.checklist_type === "pre_flight").at(-1);
  const preflightPassed = preflight?.overall_status === "passed";
  const canUpload = permissions.includes("media.upload") && (flight?.status === "flying" || flight?.status === "completed");
  const refreshing = missionsQuery.isFetching || flightsQuery.isFetching || detail.isFetching;
  const refresh = () => {
    void missionsQuery.refetch();
    if (mission && permissions.includes("sites.read")) void site.refetch();
    if (mission && permissions.includes("flights.read")) void flightsQuery.refetch();
    if (flight && permissions.includes("flights.read")) void detail.refetch();
    if (flight && permissions.includes("drones.read")) void aircraft.refetch();
    if (flight && permissions.includes("media.read")) void captures.refetch();
  };

  return <div className="page operator-workspace">
    <PageHeader title="Field operations" actions={<>
      {permissions.includes("media.read") && <Link className="button button--outline" to="/operator/uploads">Captured assets</Link>}
      {permissions.includes("missions.read") && <Button type="button" variant="outline" icon={<RefreshCw size={15} aria-hidden="true"/>} disabled={refreshing} onClick={refresh}>Refresh</Button>}
    </>}/>
    {missionsQuery.isLoading && <LoadingState label="Loading assigned missions" rows={4}/>}
    {missionsQuery.isError && <div className="enterprise-error" role="alert">
      <strong>Assigned missions could not be loaded</strong><p>{missionsQuery.error.message}</p>
    </div>}
    {missionsQuery.isSuccess && !mission && <EmptyState title="No assigned missions" description="Approved missions assigned to you appear here."/>}

    {mission && <div className="operator-layout">
      <nav className="operator-assignments" aria-label="Assigned missions">
        <h2>Assigned missions</h2>
        <ul>
          {missions.map((candidate) => <li key={candidate.mission_id}>
            <button type="button" aria-current={candidate.mission_id === mission.mission_id ? "true" : undefined} onClick={() => {
              setMissionId(candidate.mission_id);
              setFlightId("");
            }}>
              <strong>{candidate.mission_title}</strong>
              <span>{candidate.mission_code} · {candidate.status.replaceAll("_", " ")}</span>
            </button>
          </li>)}
        </ul>
      </nav>
      <section className="operator-mission" aria-labelledby="operator-mission-heading">
        <header className="operator-section-heading">
          <div><h2 id="operator-mission-heading">{mission.mission_title}</h2>
            <p>{[mission.mission_code, site.data?.site.site_name, mission.planned_start_at ? formatDateTime(mission.planned_start_at) : null].filter(Boolean).join(" · ")}</p></div>
          <StatusBadge status={mission.status}/>
        </header>
        <MarkdownContent value={mission.mission_objective}/>
        <Link to={`/operator/missions/${mission.mission_id}`}>Open mission workspace</Link>

        {permissions.includes("flights.read") && <section className="operator-flight" aria-label="Assigned flights">
          <h2>Assigned flights</h2>
          {flightsQuery.isLoading && <p role="status">Loading assigned flights…</p>}
          {flightsQuery.isError && <p role="alert">{flightsQuery.error.message}</p>}
          {flightsQuery.isSuccess && !flight && <p>No flights are assigned to you for this mission.</p>}
          {flight && <>
            <div className="operator-section-heading">
              <label className="field"><span>Flight</span><select aria-label="Flight" value={flight.flight_session_id}
                onChange={(event) => setFlightId(event.target.value)}>
                {flights.map((record) => <option key={record.flight_session_id} value={record.flight_session_id}>
                  {record.flight_code} · {record.status}
                </option>)}
              </select></label>
              <StatusBadge status={flight.status}/>
            </div>
            <dl className="operator-readiness">
              <div><dt>Mode</dt><dd>{flight.flight_mode === "manual" ? "Manual" : "Autonomous plan"}</dd></div>
              <div><dt>Aircraft</dt><dd>{aircraft.data?.drone.drone_name ?? (aircraft.isLoading ? "Loading…" : "Unavailable")}</dd></div>
              {flight.status === "planned" && <div><dt>Readiness</dt><dd>{detail.isSuccess
                ? preflight ? `Pre-flight checklist ${preflight.overall_status}` : "Pre-flight checklist pending"
                : detail.isError ? "Checklist status unavailable" : "Checking pre-flight status…"}</dd></div>}
              {aircraft.data && <div><dt>Aircraft status</dt><dd>{aircraft.data.drone.status}</dd></div>}
            </dl>
            <div className="operator-actions">
              <Link className="button button--primary" to={flightPath}>{flight.status === "planned" && !preflightPassed ? "Open checklist" : "Open flight"}</Link>
              {canUpload && <Button variant="outline" type="button" onClick={() => setUploadOpen(true)}>Upload captures</Button>}
            </div>
            {Boolean(aircraft.data?.sensors.length) && <ul className="operator-sensors" aria-label="Aircraft sensors">
              {aircraft.data?.sensors.map((sensor) => <li key={sensor.sensor_id}>
                <strong>{sensor.sensor_name}</strong><span>{sensor.status}{sensor.calibration_required ? " · Requires calibration checks" : ""}</span>
              </li>)}
            </ul>}
            {permissions.includes("media.read") && <div className="operator-captures">
              <h3>Flight captures</h3>
              {captures.isError && <p role="alert">Capture status is unavailable.</p>}
              {captures.isSuccess && captures.data.length === 0 && <p>No captures uploaded for this flight.</p>}
              {captures.data?.length ? <ul>{captures.data.map((capture) => <li key={capture.media_asset_id}>
                <Link to={`/operator/uploads/${capture.media_asset_id}`}>{capture.file_name}</Link><StatusBadge status={capture.processing_status}/>
              </li>)}</ul> : null}
            </div>}
          </>}
        </section>}
        {mapLayers.some((layer) => layer.features.length) && <section className="operator-coverage" aria-label="Survey coverage">
          <h2>Survey coverage</h2>
          <SpatialWorkspaceMap key={mission.mission_id} layers={mapLayers} showDetectionLegend={false} height={290}/>
          <p>{[coverage ? "Planned coverage" : "Registered survey boundary", mapLayers[2].features.length ? "Recorded no-fly zones in red" : null].filter(Boolean).join(" · ")}</p>
        </section>}
      </section>
    </div>}
    {mission && flight && canUpload && <StartUploadModal key={flight.flight_session_id}
      open={uploadOpen} defaultMissionId={mission.mission_id} defaultFlightCode={flight.flight_code}
      onClose={() => setUploadOpen(false)} onUploaded={() => { if (permissions.includes("media.read")) void captures.refetch(); void detail.refetch(); }}/>}
  </div>;
}
