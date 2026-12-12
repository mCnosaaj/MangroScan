import { useQuery } from "@tanstack/react-query";
import { Box, CheckCircle2, Compass, Plane, RefreshCw, ShieldCheck, Upload } from "lucide-react";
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
  const [missionFilter, setMissionFilter] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);

  const permissions = profile?.permissions ?? [];
  const scope = ["operator-workspace", profile?.id];

  const missionsQuery = useQuery({
    queryKey: [...scope, "missions"],
    queryFn: () => operationsApi.listMissions({ per_page: 100 }),
    enabled: permissions.includes("missions.read"),
    select: (records) =>
      [...records].sort(
        (a, b) =>
          (missionOrder[a.status] ?? 3) - (missionOrder[b.status] ?? 3)
          || (a.planned_start_at ?? "").localeCompare(b.planned_start_at ?? ""),
      ),
  });

  const allMissions = missionsQuery.data ?? [];
  const visibleMissions = useMemo(() => {
    const q = missionFilter.trim().toLowerCase();
    if (!q) return allMissions;
    return allMissions.filter(
      (item) =>
        item.mission_title.toLowerCase().includes(q)
        || item.mission_code.toLowerCase().includes(q)
        || item.status.toLowerCase().includes(q),
    );
  }, [allMissions, missionFilter]);

  const mission = allMissions.find((candidate) => candidate.mission_id === missionId) ?? visibleMissions[0] ?? allMissions[0];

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
    queryFn: () => mediaApi.listMedia(flight.flight_session_id, { per_page: 25 }),
    enabled: Boolean(flight && permissions.includes("media.read")),
  });

  const flightDatasets = useQuery({
    queryKey: [...scope, "sensor-datasets", flight?.flight_session_id],
    queryFn: () => mediaApi.listFlightSensorDatasets(flight.flight_session_id),
    enabled: Boolean(flight && permissions.includes("media.read")),
  });

  const coverage = mission?.planned_coverage;
  const mapLayers = useMemo<SpatialLayer[]>(() => {
    const boundaries = site.data?.site.boundaries ?? [];
    const waypoints = detail.data?.waypoints ?? [];
    return [
      {
        id: "mission",
        label: "Planned coverage",
        features: coverage ? [{ type: "Feature", geometry: coverage, properties: { name: "Planned coverage" } }] : [],
      },
      {
        id: "main",
        label: "Survey boundary",
        features: boundaries
          .filter((boundary) => boundary.boundary_type === "survey_area")
          .map((boundary) => ({ type: "Feature", geometry: boundary.boundary_geom, properties: { name: boundary.boundary_name } })),
      },
      {
        id: "exclusion",
        label: "Recorded no-fly zones",
        features: boundaries
          .filter((boundary) => boundary.boundary_type === "no_fly_zone")
          .map((boundary) => ({ type: "Feature", geometry: boundary.boundary_geom, properties: { name: boundary.boundary_name } })),
      },
      {
        id: "flight",
        label: "Flight waypoints",
        features: waypoints.map((wp) => ({
          type: "Feature",
          geometry: wp.location,
          properties: { name: `WP ${wp.sequence_no}${wp.action ? ` · ${wp.action}` : ""}` },
        })),
      },
    ];
  }, [coverage, detail.data?.waypoints, site.data?.site.boundaries]);

  const flightPath = flight ? `/missions/${flight.mission_id}/flights/${flight.flight_session_id}` : "";
  const preflight = detail.data?.checklists.filter((checklist) => checklist.checklist_type === "pre_flight").at(-1);
  const preflightPassed = preflight?.overall_status === "passed";
  const canUpload = permissions.includes("media.upload") && (flight?.status === "flying" || flight?.status === "completed");
  const totalCapturesCount = (captures.data?.length ?? 0) + (flightDatasets.data?.length ?? 0);
  const refreshing = missionsQuery.isFetching || flightsQuery.isFetching || detail.isFetching;

  const refresh = () => {
    void missionsQuery.refetch();
    if (mission && permissions.includes("sites.read")) void site.refetch();
    if (mission && permissions.includes("flights.read")) void flightsQuery.refetch();
    if (flight && permissions.includes("flights.read")) void detail.refetch();
    if (flight && permissions.includes("drones.read")) void aircraft.refetch();
    if (flight && permissions.includes("media.read")) {
      void captures.refetch();
      void flightDatasets.refetch();
    }
  };

  return (
    <div className="page operator-workspace">
      <PageHeader
        eyebrow="Drone Operator · Field Operations"
        title="Field Operations Console"
        description="Review assigned survey missions, pre-flight clearance gates, aircraft hardware readiness, and captured dataset uploads."
        actions={
          <>
            {permissions.includes("media.read") && (
              <Link className="button button--outline button--sm" to="/operator/uploads">
                Captured assets
              </Link>
            )}
            {permissions.includes("drones.read") && (
              <Link className="button button--outline button--sm" to="/operator/fleet">
                Fleet &amp; sensors
              </Link>
            )}
            {permissions.includes("missions.read") && (
              <Button
                disabled={refreshing}
                icon={<RefreshCw aria-hidden="true" size={14} />}
                size="sm"
                type="button"
                variant="outline"
                onClick={refresh}
              >
                Refresh
              </Button>
            )}
          </>
        }
      />

      {missionsQuery.isLoading && <LoadingState label="Loading assigned missions" rows={4} />}
      {missionsQuery.isError && (
        <div className="enterprise-error" role="alert">
          <strong>Assigned missions could not be loaded</strong>
          <p>{missionsQuery.error.message}</p>
        </div>
      )}
      {missionsQuery.isSuccess && !mission && (
        <EmptyState title="No assigned missions" description="Approved or assigned missions for your organization appear here." />
      )}

      {mission && (
        <>
          <section className="operator-kpi-strip" aria-label="Operational summary">
            <article className="operator-kpi-card">
              <span className="operator-kpi-card__label">
                Assigned Missions <Compass aria-hidden="true" size={14} />
              </span>
              <strong className="operator-kpi-card__value">{allMissions.length}</strong>
              <span className="operator-kpi-card__sub">
                {allMissions.filter((m) => m.status === "in_progress").length} in progress · {allMissions.filter((m) => m.status === "approved").length} approved
              </span>
            </article>

            <article className="operator-kpi-card">
              <span className="operator-kpi-card__label">
                Mission Sorties <Plane aria-hidden="true" size={14} />
              </span>
              <strong className="operator-kpi-card__value">{flights.length}</strong>
              <span className="operator-kpi-card__sub">
                {flights.filter((f) => f.status === "completed").length} completed · {flights.filter((f) => f.status === "planned").length} planned
              </span>
            </article>

            <article className="operator-kpi-card">
              <span className="operator-kpi-card__label">
                Pre-flight Gate <ShieldCheck aria-hidden="true" size={14} />
              </span>
              <strong className="operator-kpi-card__value">
                {!flight
                  ? "—"
                  : flight.status === "completed" || flight.status === "flying" || preflightPassed
                    ? "Cleared"
                    : "Pending"}
              </strong>
              <span className="operator-kpi-card__sub">
                {!flight ? "No sortie selected" : preflight ? `Latest checklist: ${preflight.overall_status}` : "Checklist required before takeoff"}
              </span>
            </article>

            <article className="operator-kpi-card">
              <span className="operator-kpi-card__label">
                Flight Captures <Upload aria-hidden="true" size={14} />
              </span>
              <strong className="operator-kpi-card__value">{totalCapturesCount}</strong>
              <span className="operator-kpi-card__sub">
                {captures.data?.length ?? 0} media · {flightDatasets.data?.length ?? 0} spatial datasets
              </span>
            </article>
          </section>

          <div className="operator-layout">
            <nav className="operator-assignments" aria-label="Assigned missions">
              <div className="operator-assignments__header">
                <h2>Mission Queue</h2>
                <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{visibleMissions.length} shown</span>
              </div>

              {allMissions.length > 3 ? (
                <input
                  aria-label="Filter assigned missions"
                  className="an-field-input"
                  placeholder="Filter mission code or title..."
                  type="search"
                  value={missionFilter}
                  onChange={(event) => setMissionFilter(event.target.value)}
                />
              ) : null}

              <ul>
                {visibleMissions.map((candidate) => (
                  <li key={candidate.mission_id}>
                    <button
                      aria-current={candidate.mission_id === mission.mission_id ? "true" : undefined}
                      type="button"
                      onClick={() => {
                        setMissionId(candidate.mission_id);
                        setFlightId("");
                      }}
                    >
                      <div className="operator-mission-btn-top">
                        <span>{candidate.mission_code}</span>
                        <StatusBadge status={candidate.status} />
                      </div>
                      <strong>{candidate.mission_title}</strong>
                      <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                        {candidate.planned_start_at ? formatDateTime(candidate.planned_start_at) : "Schedule pending"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="operator-main-deck">
              <section className="operator-mission-card" aria-labelledby="operator-mission-heading">
                <header className="operator-section-heading">
                  <div>
                    <span className="section-kicker">{mission.mission_code} · {site.data?.site.site_name ?? "Survey site"}</span>
                    <h2 id="operator-mission-heading">{mission.mission_title}</h2>
                    <p>
                      {[
                        mission.planned_start_at ? `Window: ${formatDateTime(mission.planned_start_at)}` : null,
                        mission.coverage_target_hectares != null ? `Target: ${mission.coverage_target_hectares} ha` : null,
                      ].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <StatusBadge status={mission.status} />
                    <Link className="button button--outline button--sm" to={`/operator/missions/${mission.mission_id}`}>
                      Mission Workspace
                    </Link>
                  </div>
                </header>

                <MarkdownContent value={mission.mission_objective} />
              </section>

              {permissions.includes("flights.read") && (
                <section className="operator-flight-card" aria-label="Active sortie readiness">
                  <div className="operator-flight-controls">
                    <label className="field">
                      <span>Assigned Flight Sortie</span>
                      <select
                        aria-label="Flight"
                        value={flight?.flight_session_id ?? ""}
                        onChange={(event) => setFlightId(event.target.value)}
                      >
                        {flights.map((record) => (
                          <option key={record.flight_session_id} value={record.flight_session_id}>
                            {record.flight_code} · {record.status.replaceAll("_", " ")}
                          </option>
                        ))}
                      </select>
                    </label>

                    {flight ? (
                      <div className="operator-actions">
                        <StatusBadge status={flight.status} />
                        <Link className="button button--primary button--sm" to={flightPath}>
                          <CheckCircle2 aria-hidden="true" size={14} />
                          {flight.status === "planned" && !preflightPassed ? "Open Pre-Flight Checklist" : "Open Flight Workspace"}
                        </Link>
                        {canUpload && (
                          <Button
                            icon={<Upload aria-hidden="true" size={14} />}
                            size="sm"
                            type="button"
                            variant="outline"
                            onClick={() => setUploadOpen(true)}
                          >
                            Upload Captures
                          </Button>
                        )}
                      </div>
                    ) : null}
                  </div>

                  {flightsQuery.isLoading && <p role="status">Loading assigned flights…</p>}
                  {flightsQuery.isError && <p role="alert">{flightsQuery.error.message}</p>}
                  {flightsQuery.isSuccess && !flight && <p style={{ margin: 0, color: "var(--text-muted)" }}>No flights are scheduled for this mission yet.</p>}

                  {flight && (
                    <>
                      <dl className="operator-readiness">
                        <div>
                          <dt>Execution Mode</dt>
                          <dd>{flight.flight_mode === "manual" ? "Manual control" : "Autonomous mission"}</dd>
                          <small>
                            {flight.flight_mode === "autonomous"
                              ? `${detail.data?.waypoints.length ?? 0} waypoints planned`
                              : "Direct pilot control"}
                          </small>
                        </div>

                        <div>
                          <dt>Assigned Aircraft</dt>
                          <dd>{aircraft.data?.drone.drone_name ?? (aircraft.isLoading ? "Loading…" : "Unavailable")}</dd>
                          <small>
                            {aircraft.data
                              ? `${aircraft.data.drone.model || "Aircraft"} · ${aircraft.data.drone.status}`
                              : "Hardware status check"}
                          </small>
                        </div>

                        <div>
                          <dt>Pre-flight Gate</dt>
                          <dd>
                            {detail.isSuccess
                              ? preflight
                                ? `Checklist ${preflight.overall_status}`
                                : "Checklist pending"
                              : detail.isError
                                ? "Status unavailable"
                                : "Checking…"}
                          </dd>
                          <small>{preflightPassed ? "Ready for takeoff / execution" : "Submit safety checklist in flight workspace"}</small>
                        </div>

                        <div>
                          <dt>Planned Altitude</dt>
                          <dd>{flight.planned_altitude_meters != null ? `${flight.planned_altitude_meters} m` : "—"}</dd>
                          <small>
                            {flight.started_at
                              ? `Started ${formatDateTime(flight.started_at)}`
                              : "Awaiting sortie start"}
                          </small>
                        </div>
                      </dl>

                      {Boolean(aircraft.data?.sensors.length) && (
                        <div>
                          <strong style={{ display: "block", fontSize: "0.78rem", color: "var(--text-muted)", marginBottom: "0.4rem" }}>
                            Attached Payload Sensors
                          </strong>
                          <ul className="operator-sensors" aria-label="Aircraft sensors">
                            {aircraft.data?.sensors.map((sensor) => (
                              <li key={sensor.sensor_id}>
                                <div>
                                  <strong style={{ display: "block" }}>{sensor.sensor_name}</strong>
                                  <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                                    {sensor.sensor_type.replaceAll("_", " ")}
                                    {sensor.calibration_required ? " · Calibration verification required" : ""}
                                  </span>
                                </div>
                                <StatusBadge status={sensor.status} />
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </>
                  )}
                </section>
              )}

              <div className="operator-bottom-grid">
                {permissions.includes("media.read") && flight && (
                  <section className="operator-subpanel" aria-label="Flight captures and spatial datasets">
                    <div className="operator-section-heading">
                      <div>
                        <h2>Captures &amp; Datasets</h2>
                        <p>Media assets and E57 scans registered on {flight.flight_code}</p>
                      </div>
                      {canUpload && (
                        <Button size="sm" variant="outline" type="button" onClick={() => setUploadOpen(true)}>
                          Upload
                        </Button>
                      )}
                    </div>

                    {(captures.isError || flightDatasets.isError) && <p role="alert">Capture status is unavailable.</p>}

                    {totalCapturesCount === 0 && !captures.isLoading && !flightDatasets.isLoading ? (
                      <EmptyState
                        compact
                        title="No captures uploaded"
                        description={
                          canUpload
                            ? "Upload flight imagery, videos, or E57 scans to begin AI & spatial processing."
                            : "Capture uploads become available once this flight is active or completed."
                        }
                      />
                    ) : (
                      <ul className="operator-captures-list">
                        {flightDatasets.data?.map((ds) => (
                          <li key={ds.sensor_dataset_id}>
                            <Link to={`/operator/spatial-datasets/${ds.sensor_dataset_id}`}>
                              <Box aria-hidden="true" size={13} style={{ marginRight: 5, verticalAlign: "text-bottom" }} />
                              <strong>{ds.file_name}</strong> ({ds.file_format})
                            </Link>
                            <StatusBadge status={ds.processing_status ?? "uploaded"} />
                          </li>
                        ))}
                        {captures.data?.map((capture) => (
                          <li key={capture.media_asset_id}>
                            <Link to={`/operator/uploads/${capture.media_asset_id}`}>
                              {capture.file_name}
                            </Link>
                            <StatusBadge status={capture.processing_status} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}

                {mapLayers.some((layer) => layer.features.length > 0) && (
                  <section className="operator-subpanel" aria-label="Survey coverage">
                    <div className="operator-section-heading">
                      <div>
                        <h2>Survey Area &amp; Waypoints</h2>
                        <p>
                          {[coverage ? "Planned coverage" : "Registered survey boundary", mapLayers[2].features.length ? "No-fly zones in red" : null]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                    </div>
                    <SpatialWorkspaceMap key={mission.mission_id} layers={mapLayers} showDetectionLegend={false} height={300} />
                  </section>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {mission && flight && canUpload && (
        <StartUploadModal
          key={flight.flight_session_id}
          defaultFlightCode={flight.flight_code}
          defaultMissionId={mission.mission_id}
          open={uploadOpen}
          onClose={() => setUploadOpen(false)}
          onUploaded={() => {
            if (permissions.includes("media.read")) {
              void captures.refetch();
              void flightDatasets.refetch();
            }
            void detail.refetch();
          }}
        />
      )}
    </div>
  );
}
