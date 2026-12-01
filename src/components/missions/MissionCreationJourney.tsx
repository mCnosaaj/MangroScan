import { useEffect, useMemo, useState } from "react";
import type { Feature } from "geojson";
import {
  BatteryCharging,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  MapPinned,
  Plane,
  Plus,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { ApiError } from "../../api/client";
import { RichTextEditor, MarkdownContent } from "../common/RichTextEditor";
import {
  polygonFromCoordinates,
  researcherWorkflowService,
  type Coordinate,
  type MissionJourneyResult,
  type MissionPlanningOptions,
  type MissionSortieInput,
  type PlanningSite,
} from "../../services/researcherWorkflowService";
import { AppCallout } from "../common/AppCallout";
import { Button } from "../common/Button";
import { LoadingState } from "../common/LoadingState";
import { GeometryEditorMap } from "../maps/GeometryEditorMap";
import { SpatialWorkspaceMap, type SpatialLayer } from "../maps/SpatialWorkspaceMap";
import { generateUuid } from "../../utils/uuid";

const steps = [
  { label: "Select Survey Site", icon: MapPinned },
  { label: "Mission Details", icon: ClipboardList },
  { label: "Define Coverage", icon: MapPinned },
  { label: "Assign Team", icon: Users },
  { label: "Drone & Sensors", icon: Plane },
  { label: "Assign Batteries", icon: BatteryCharging },
  { label: "Plan Sorties", icon: CalendarClock },
  { label: "Review & Create", icon: ShieldCheck },
];

interface SortieDraft {
  localId: string;
  sortie_code: string;
  objective: string;
  operator_user_id: string;
  drone_id: string;
  planned_start: string;
  altitude_m: string;
  flight_mode: "autonomous" | "manual";
  route: Coordinate[];
}

const newSortie = (): SortieDraft => ({
  localId: generateUuid(),
  sortie_code: "",
  objective: "",
  operator_user_id: "",
  drone_id: "",
  planned_start: "",
  altitude_m: "45",
  flight_mode: "autonomous",
  route: [],
});

function feature(geometry: Feature["geometry"], properties: Record<string, unknown> = {}): Feature {
  return { type: "Feature", geometry, properties };
}

function siteLayers(site?: PlanningSite): SpatialLayer[] {
  if (!site) return [];
  return [
    {
      id: "main",
      label: "Site boundaries",
      features: site.boundaries.map((boundary) => feature(boundary.geometry, {
        name: boundary.name,
        boundary_type: boundary.boundary_type,
      })),
    },
    {
      id: "plot",
      label: "Monitoring plots",
      features: site.plots.map((plot) => feature(plot.geometry, {
        name: plot.name,
        plot_id: plot.plot_id,
        plot_code: plot.plot_code,
      })),
    },
  ];
}

function plotCoverage(site: PlanningSite, plotIds: string[]): Coordinate[] {
  const points = site.plots
    .filter((plot) => plotIds.includes(plot.plot_id))
    .flatMap((plot) => plot.geometry.coordinates[0].slice(0, -1) as Coordinate[])
    .sort(([leftLng, leftLat], [rightLng, rightLat]) => leftLng - rightLng || leftLat - rightLat);
  if (points.length <= 3) return points;
  const cross = (origin: Coordinate, next: Coordinate, candidate: Coordinate) =>
    (next[0] - origin[0]) * (candidate[1] - origin[1]) - (next[1] - origin[1]) * (candidate[0] - origin[0]);
  const lower: Coordinate[] = [];
  for (const point of points) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) lower.pop();
    lower.push(point);
  }
  const upper: Coordinate[] = [];
  for (const point of [...points].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) upper.pop();
    upper.push(point);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

export function MissionCreationJourney({
  onCreated,
  compact = false,
}: {
  onCreated: (result: MissionJourneyResult) => void;
  compact?: boolean;
}) {
  const { profile } = useAuth();
  const [searchParams] = useSearchParams();
  const requestedSiteId = searchParams.get("site") ?? "";
  const [step, setStep] = useState(0);
  const [options, setOptions] = useState<MissionPlanningOptions | null>(null);
  const [loadingError, setLoadingError] = useState("");
  const [siteId, setSiteId] = useState(requestedSiteId);
  const [details, setDetails] = useState({
    mission_code: "",
    title: "",
    objective: "",
    planned_start: "",
    planned_end: "",
    coverage_target_ha: "",
    priority: "medium" as "low" | "medium" | "high" | "urgent",
    notes: "",
  });
  const [coverage, setCoverage] = useState<Coordinate[]>([]);
  const [coverageSource, setCoverageSource] = useState<"researcher_map" | "monitoring_plots">("researcher_map");
  const [selectedPlots, setSelectedPlots] = useState<string[]>([]);
  const [researcherId, setResearcherId] = useState("");
  const [operatorId, setOperatorId] = useState("");
  const [specialistId, setSpecialistId] = useState("");
  const [supportIds, setSupportIds] = useState<string[]>([]);
  const [droneId, setDroneId] = useState("");
  const [sensorIds, setSensorIds] = useState<string[]>([]);
  const [batteryIds, setBatteryIds] = useState<string[]>([]);
  const [sorties, setSorties] = useState<SortieDraft[]>([]);
  const [sortie, setSortie] = useState<SortieDraft>(newSortie);
  const [saveState, setSaveState] = useState({ saving: false, error: "" });

  useEffect(() => {
    void researcherWorkflowService.planningOptions()
      .then((data) => {
        setOptions(data);
        setSiteId((current) => current || requestedSiteId || data.sites[0]?.site_id || "");
        const currentResearcher = data.people.find((person) => person.user_id === profile?.id)
          ?? data.people.find((person) => person.role_code === "researcher");
        setResearcherId((current) => current || currentResearcher?.user_id || "");
      })
      .catch((error: unknown) => setLoadingError(error instanceof Error ? error.message : "Mission planning options are unavailable."));
  }, [profile?.id, requestedSiteId]);

  const site = options?.sites.find((candidate) => candidate.site_id === siteId);
  const researchers = options?.people.filter((person) => person.role_code === "researcher" || person.role_codes?.includes("researcher")) ?? [];
  const operators = useMemo(() => {
    const people = options?.people ?? [];
    const configured = people.filter((person) => person.role_code === "drone_operator" || person.role_codes?.includes("drone_operator"));
    return configured.length ? configured : people;
  }, [options?.people]);
  const specialists = options?.people.filter((person) => person.role_code === "environmental_specialist" || person.role_codes?.includes("environmental_specialist")) ?? [];
  const compatibleSensors = useMemo(
    () => options?.sensors.filter((sensor) => !sensor.drone_id || sensor.drone_id === droneId) ?? [],
    [droneId, options?.sensors],
  );
  const contextFeatures = useMemo(
    () => siteLayers(site).flatMap((layer) => layer.features.map((item) => ({
      ...item,
      properties: { ...(item.properties ?? {}), selected: layer.id === "plot" && selectedPlots.includes(String(item.properties?.plot_id ?? "")) },
    }))),
    [selectedPlots, site],
  );
  const selectedDrone = options?.drones.find((drone) => drone.drone_id === droneId);

  useEffect(() => {
    setSensorIds((current) => current.filter((id) => compatibleSensors.some((sensor) => sensor.sensor_id === id)));
    setSortie((current) => ({ ...current, drone_id: current.drone_id || droneId }));
  }, [compatibleSensors, droneId]);

  useEffect(() => {
    setSortie((current) => ({ ...current, operator_user_id: current.operator_user_id || operatorId }));
  }, [operatorId]);

  useEffect(() => {
    if (!operatorId && operators[0]) setOperatorId(operators[0].user_id);
  }, [operatorId, operators]);

  const selectSite = (nextSiteId: string) => {
    setSiteId(nextSiteId);
    setCoverage([]);
    setCoverageSource("researcher_map");
    setSelectedPlots([]);
    setSorties([]);
    setSortie(newSortie());
  };

  const useMainBoundary = () => {
    const boundary = site?.boundaries.find((candidate) => candidate.boundary_type === "main") ?? site?.boundaries[0];
    const ring = boundary?.geometry.coordinates[0];
    if (ring) {
      setCoverage(ring.slice(0, -1).map(([longitude, latitude]) => [longitude, latitude] as Coordinate));
      setCoverageSource("researcher_map");
    }
  };

  const useSelectedPlots = () => {
    if (!site || !selectedPlots.length) return;
    const nextCoverage = plotCoverage(site, selectedPlots);
    if (nextCoverage.length >= 3) {
      setCoverage(nextCoverage);
      setCoverageSource("monitoring_plots");
    }
  };

  const addSortie = () => {
    if (!sortie.sortie_code || !sortie.objective.trim() || !sortie.operator_user_id || !sortie.drone_id || !sortie.planned_start || sortie.route.length < 2) return;
    setSorties((current) => [...current, sortie]);
    setSortie({
      ...newSortie(),
      operator_user_id: operatorId,
      drone_id: droneId,
      planned_start: sortie.planned_start,
      altitude_m: sortie.altitude_m,
    });
  };

  const validStep = [
    Boolean(site),
    Boolean(details.mission_code.trim() && details.title.trim() && details.objective.trim() && details.planned_start && details.planned_end && details.planned_end > details.planned_start),
    coverage.length >= 3,
    Boolean(researcherId && operatorId && specialistId),
    Boolean(droneId),
    true,
    sorties.length > 0,
    true,
  ][step];

  const reviewLayers = useMemo<SpatialLayer[]>(() => {
    const layers = siteLayers(site);
    if (coverage.length >= 3) {
      layers.push({
        id: "mission",
        label: "Planned mission coverage",
        features: [feature(polygonFromCoordinates(coverage), { name: details.mission_code })],
      });
    }
    if (sorties.length) {
      layers.push({
        id: "flight",
        label: "Planned sortie routes",
        features: sorties.map((item) => feature(
          { type: "LineString", coordinates: item.route },
          { name: item.sortie_code },
        )),
      });
    }
    return layers;
  }, [coverage, details.mission_code, site, sorties]);

  const createMission = async () => {
    if (!site || coverage.length < 3) return;
    setSaveState({ saving: true, error: "" });
    try {
      const team = [
        { user_id: researcherId, team_role: "researcher" },
        { user_id: operatorId, team_role: "drone_operator" },
        ...(specialistId ? [{ user_id: specialistId, team_role: "environmental_specialist" }] : []),
        ...supportIds
          .filter((id) => ![researcherId, operatorId, specialistId].includes(id))
          .map((user_id) => ({ user_id, team_role: "observer" })),
      ];
      const result = await researcherWorkflowService.createMission({
        site_id: site.site_id,
        ...details,
        coverage_target_ha: details.coverage_target_ha ? Number(details.coverage_target_ha) : undefined,
        coverage: { geometry: polygonFromCoordinates(coverage), source: coverageSource },
        excluded_areas: [],
        plot_ids: selectedPlots,
        team,
        drone_ids: [droneId],
        sensor_ids: sensorIds,
        battery_ids: batteryIds,
        sorties: sorties.map((item): MissionSortieInput => ({
          sortie_code: item.sortie_code,
          objective: item.objective,
          operator_user_id: item.operator_user_id,
          drone_id: item.drone_id,
          planned_start: item.planned_start,
          altitude_m: Number(item.altitude_m),
          flight_mode: item.flight_mode,
          route: item.route,
          coverage_geometry: polygonFromCoordinates(coverage),
        })),
      });
      onCreated(result);
    } catch (error) {
      const detail = error instanceof ApiError
        ? Object.entries(error.fieldErrors).flatMap(([field, messages]) => messages.map((item) => `${field}: ${item}`)).join(" ")
        : "";
      setSaveState({ saving: false, error: detail || (error instanceof Error ? error.message : "Mission creation failed.") });
    }
  };

  if (loadingError) return <div className="enterprise-error" role="alert"><strong>Mission journey could not start</strong><p>{loadingError}</p></div>;
  if (!options) return <LoadingState compact={compact} label="Loading survey sites, people, and mission-ready equipment…" rows={compact ? 4 : 6} />;

  return <div className={`mission-creation-journey ${compact ? "mission-creation-journey--compact" : ""}`}>
    <nav className="mission-journey-steps" aria-label="Mission creation steps">
      {steps.map(({ label, icon: Icon }, index) => <button
        aria-current={index === step ? "step" : undefined}
        className={`${index === step ? "active" : ""} ${index < step ? "complete" : ""}`}
        key={label}
        onClick={() => index <= step && setStep(index)}
        type="button"
      >
        <span>{index < step ? <Check size={15}/> : <Icon size={15}/>}</span>
        <small>Step {index + 1}</small>
        <strong>{label}</strong>
      </button>)}
    </nav>

    <section className="mission-journey-body panel">
      {step === 0 && <div className="mission-step">
        <div className="mission-step__heading"><MapPinned/><div><h2>Select Survey Site</h2><p>Choose a mapped site and inspect its scientific context before planning.</p></div></div>
        <label className="field"><span>Survey site <b>*</b></span><select aria-label="Survey site" value={siteId} onChange={(event) => selectSite(event.target.value)}><option value="">Select a registered site</option>{options.sites.map((candidate) => <option key={candidate.site_id} value={candidate.site_id}>{candidate.site_code} · {candidate.name}</option>)}</select></label>
        {site ? <div className="site-selection-grid">
          <SpatialWorkspaceMap height={390} layers={siteLayers(site)}/>
          <aside className="panel mission-context-card">
            <span className="section-kicker">Selected site</span><h3>{site.name}</h3><strong>{site.area_hectares ?? 0} hectares</strong>
            <dl><div><dt>Location</dt><dd>{site.location || "Not recorded"}</dd></div><div><dt>Boundaries</dt><dd>{site.boundaries.length}</dd></div><div><dt>Monitoring plots</dt><dd>{site.plots.length}</dd></div><div><dt>Latest mission</dt><dd>{site.latest_mission?.mission_code ?? "No prior mission"}</dd></div><div><dt>Access</dt><dd>{site.access_notes || "No special access notes"}</dd></div></dl>
          </aside>
        </div> : <div className="contextual-empty"><strong>Select a survey site</strong><p>The site map, boundaries, plots, access notes, and latest mission will appear here.</p></div>}
      </div>}

      {step === 1 && <div className="mission-step">
        <div className="mission-step__heading"><ClipboardList/><div><h2>Mission Details</h2><p>Define the scientific objective, schedule, priority, and target coverage.</p></div></div>
        <div className="form-grid">
          <label className="field"><span>Mission code <b>*</b></span><input aria-label="Mission code" required value={details.mission_code} onChange={(event) => setDetails({ ...details, mission_code: event.target.value })}/></label>
          <label className="field"><span>Mission title <b>*</b></span><input aria-label="Mission title" required value={details.title} onChange={(event) => setDetails({ ...details, title: event.target.value })}/></label>
          <div className="field field--wide">
            <span>Scientific objective <b>*</b></span>
            <RichTextEditor
              ariaLabel="Mission objective"
              compact
              id="mission-objective"
              maxLength={10_000}
              onChange={(value) => setDetails({ ...details, objective: value })}
              placeholder="Define the scientific purpose, hypotheses, and protocol targets…"
              value={details.objective}
            />
          </div>
          <label className="field"><span>Planned start <b>*</b></span><input aria-label="Planned start" required type="datetime-local" value={details.planned_start} onChange={(event) => setDetails({ ...details, planned_start: event.target.value })}/></label>
          <label className="field"><span>Planned end <b>*</b></span><input aria-label="Planned end" required type="datetime-local" value={details.planned_end} onChange={(event) => setDetails({ ...details, planned_end: event.target.value })}/></label>
          <label className="field"><span>Target coverage (ha)</span><input min=".01" step=".01" type="number" value={details.coverage_target_ha} onChange={(event) => setDetails({ ...details, coverage_target_ha: event.target.value })}/></label>
          <label className="field"><span>Priority</span><select value={details.priority} onChange={(event) => setDetails({ ...details, priority: event.target.value as typeof details.priority })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
          <div className="field field--wide">
            <span>Planning notes</span>
            <RichTextEditor
              ariaLabel="Planning notes"
              compact
              id="mission-planning-notes"
              maxLength={10_000}
              onChange={(value) => setDetails({ ...details, notes: value })}
              placeholder="Operational constraints, safety precautions, weather windows…"
              value={details.notes}
            />
          </div>
        </div>
      </div>}

      {step === 2 && <div className="mission-step">
        <div className="mission-step__heading"><MapPinned/><div><h2>Define Coverage</h2><p>Use the entire site boundary or draw the exact polygon to survey.</p></div></div>
        <div className="coverage-toolbar"><div className="coverage-toolbar__actions"><Button disabled={!site?.boundaries.length} onClick={useMainBoundary} type="button" variant="outline">Use entire site boundary</Button><Button disabled={!selectedPlots.length} onClick={useSelectedPlots} type="button" variant="outline">Use selected plots as coverage</Button></div><span>{coverage.length >= 3 ? coverageSource === "monitoring_plots" ? "Monitoring-plot coverage ready" : "Coverage polygon ready" : "Draw at least three vertices"}</span></div>
        <GeometryEditorMap contextFeatures={contextFeatures} label="Draw planned mission coverage" mode="polygon" onChange={(next) => { setCoverage(next); setCoverageSource("researcher_map"); }} value={coverage}/>
        <div className="mission-choice-section"><strong>Monitoring plots included</strong><small className="mission-choice-section__hint">Selected plots are highlighted on the map and can be used as the mission coverage.</small><div className="select-card-grid">{site?.plots.map((plot) => <label className={`select-card ${selectedPlots.includes(plot.plot_id) ? "selected" : ""}`} key={plot.plot_id}><input checked={selectedPlots.includes(plot.plot_id)} onChange={(event) => setSelectedPlots((current) => event.target.checked ? [...current, plot.plot_id] : current.filter((id) => id !== plot.plot_id))} type="checkbox"/><span className="choice-card__box"><Check size={13}/></span><span><strong>{plot.plot_code}</strong><small>{plot.name} · {plot.area_square_meters ?? 0} m²</small></span></label>)}</div></div>
      </div>}

      {step === 3 && <div className="mission-step">
        <div className="mission-step__heading"><Users/><div><h2>Assign Team</h2><p>Connect accountable organization users to mission roles.</p></div></div>
        <div className="form-grid">
          <label className="field"><span>Lead Researcher <b>*</b></span><select aria-label="Lead Researcher" value={researcherId} onChange={(event) => setResearcherId(event.target.value)}>{researchers.map((person) => <option key={person.user_id} value={person.user_id}>{person.user_id === profile?.id ? `${person.name} (Myself)` : person.name}</option>)}</select></label>
          <label className="field"><span>Drone Operator <b>*</b></span><select aria-label="Drone Operator" value={operatorId} onChange={(event) => setOperatorId(event.target.value)}><option value="">Select operator</option>{operators.map((person) => <option key={person.user_id} value={person.user_id}>{person.name}</option>)}</select></label>
          <label className="field"><span>Environmental Specialist <b>*</b></span><select aria-label="Environmental Specialist" required value={specialistId} onChange={(event) => setSpecialistId(event.target.value)}><option value="">Select specialist</option>{specialists.map((person) => <option key={person.user_id} value={person.user_id}>{person.name}</option>)}</select></label>
          <div className="field field--wide"><span>Observers / supporting members</span><div className="select-card-grid">{options.people.filter((person) => ![researcherId, operatorId, specialistId].includes(person.user_id)).map((person) => <label className={`select-card ${supportIds.includes(person.user_id) ? "selected" : ""}`} key={person.user_id}><input checked={supportIds.includes(person.user_id)} onChange={(event) => setSupportIds((current) => event.target.checked ? [...current, person.user_id] : current.filter((id) => id !== person.user_id))} type="checkbox"/><span className="choice-card__box"><Check size={13}/></span><span><strong>{person.name}</strong><small>{person.role_name}</small></span></label>)}</div></div>
        </div>
      </div>}

      {step === 4 && <div className="mission-step">
        <div className="mission-step__heading"><Plane/><div><h2>Assign Drone & Sensors</h2><p>Only organization equipment with compatible sensor mounting is available.</p></div></div>
        <div className="resource-card-grid">{options.drones.map((drone) => <button className={`resource-card ${droneId === drone.drone_id ? "selected" : ""}`} disabled={drone.status !== "available"} key={drone.drone_id} onClick={() => setDroneId(drone.drone_id)} type="button"><Plane/><span><strong>{drone.name}</strong><small>{drone.asset_code} · {drone.model ?? "Model not recorded"}</small></span><em>{drone.status}</em></button>)}</div>
        {selectedDrone && <div className="mission-choice-section"><strong>Compatible sensors for {selectedDrone.name}</strong><div className="resource-card-grid">{compatibleSensors.map((sensor) => {
          const calibrationValid = sensor.calibration?.is_valid && (!sensor.calibration.valid_until || new Date(sensor.calibration.valid_until) > new Date());
          return <label className={`resource-card ${sensorIds.includes(sensor.sensor_id) ? "selected" : ""}`} key={sensor.sensor_id}><input checked={sensorIds.includes(sensor.sensor_id)} onChange={(event) => setSensorIds((current) => event.target.checked ? [...current, sensor.sensor_id] : current.filter((id) => id !== sensor.sensor_id))} type="checkbox"/><ShieldCheck/><span><strong>{sensor.name}</strong><small>{sensor.sensor_type} · {sensor.asset_code}</small></span><em className={calibrationValid ? "success" : "warning"}>{sensor.calibration ? calibrationValid ? "Calibration valid" : "Calibration attention" : "No calibration record"}</em></label>;
        })}</div></div>}
      </div>}

      {step === 5 && <div className="mission-step">
        <div className="mission-step__heading"><BatteryCharging/><div><h2>Assign Batteries</h2><p>Reserve enough mission-ready packs for the planned sortie count.</p></div></div>
        {options.batteries.length === 0 ? (
          <AppCallout
            description="No battery packs are currently registered in this organization. You may proceed without batteries or register packs in hardware management."
            title="No batteries available"
            tone="info"
          />
        ) : (
          <div className="resource-card-grid">
            {options.batteries.map((battery) => {
              const selected = batteryIds.includes(battery.battery_id);
              const isReady = battery.status === "available";
              return (
                <label
                  key={battery.battery_id}
                  className={`resource-card ${selected ? "selected" : ""} ${!isReady ? "disabled" : ""}`}
                >
                  <input
                    checked={selected}
                    disabled={!isReady}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setBatteryIds((prev) => [...prev, battery.battery_id]);
                      } else {
                        setBatteryIds((prev) => prev.filter((id) => id !== battery.battery_id));
                      }
                    }}
                    type="checkbox"
                  />
                  <BatteryCharging />
                  <span>
                    <strong>{battery.asset_code}</strong>
                    <small>{battery.serial_number ? `SN: ${battery.serial_number}` : "Battery pack"}</small>
                  </span>
                  <em className={isReady ? "success" : "warning"}>{battery.status}</em>
                </label>
              );
            })}
          </div>
        )}
      </div>}

      {step === 6 && <div className="mission-step">
        <div className="mission-step__heading"><CalendarClock/><div><h2>Plan Sorties</h2><p>Add one or more spatially defined flights under this mission.</p></div></div>
        <div className="form-grid">
          <label className="field"><span>Sortie code <b>*</b></span><input aria-label="Sortie code" value={sortie.sortie_code} onChange={(event) => setSortie({ ...sortie, sortie_code: event.target.value })}/></label>
          <label className="field"><span>Assigned operator <b>*</b></span><select aria-label="Sortie operator" value={sortie.operator_user_id} onChange={(event) => setSortie({ ...sortie, operator_user_id: event.target.value })}><option value="">Select operator</option>{operators.filter((person) => person.user_id === operatorId || supportIds.includes(person.user_id)).map((person) => <option key={person.user_id} value={person.user_id}>{person.name}</option>)}</select></label>
          <div className="field field--wide">
            <span>Flight objective <b>*</b></span>
            <RichTextEditor
              ariaLabel="Flight objective"
              compact
              id="sortie-objective"
              maxLength={5_000}
              onChange={(value) => setSortie({ ...sortie, objective: value })}
              placeholder="Flight goals, sensor passes, and coverage specifics…"
              value={sortie.objective}
            />
          </div>
          <label className="field"><span>Planned drone <b>*</b></span><select aria-label="Sortie drone" value={sortie.drone_id} onChange={(event) => setSortie({ ...sortie, drone_id: event.target.value })}><option value="">Select drone</option>{options.drones.filter((drone) => drone.drone_id === droneId).map((drone) => <option key={drone.drone_id} value={drone.drone_id}>{drone.name}</option>)}</select></label>
          <label className="field"><span>Planned start <b>*</b></span><input aria-label="Sortie planned start" type="datetime-local" value={sortie.planned_start} onChange={(event) => setSortie({ ...sortie, planned_start: event.target.value })}/></label>
          <label className="field"><span>Altitude (meters) <b>*</b></span><input aria-label="Sortie altitude" min="10" step="1" type="number" value={sortie.altitude_m} onChange={(event) => setSortie({ ...sortie, altitude_m: event.target.value })}/></label>
          <label className="field"><span>Flight mode <b>*</b></span><select aria-label="Flight mode" value={sortie.flight_mode} onChange={(event) => setSortie({ ...sortie, flight_mode: event.target.value as SortieDraft["flight_mode"] })}><option value="autonomous">Autonomous</option><option value="manual">Manual</option></select></label>
        </div>
        <GeometryEditorMap contextFeatures={contextFeatures} label={sortie.flight_mode === "manual" ? "Draw manual flight reference route" : "Draw planned sortie route"} mode="line" onChange={(route) => setSortie({ ...sortie, route })} value={sortie.route}/>
        <Button disabled={!sortie.sortie_code || !sortie.objective.trim() || !sortie.operator_user_id || !sortie.drone_id || !sortie.planned_start || sortie.route.length < 2} icon={<Plus size={16}/>} onClick={addSortie} type="button">Add Planned Sortie</Button>
        <div className="planned-sorties">{sorties.map((item, index) => <article key={item.localId}><span>{index + 1}</span><div><strong>{item.sortie_code}</strong><small>{item.objective}</small><small>{item.flight_mode === "manual" ? "Manual" : "Autonomous"} · {item.route.length} waypoints · {item.altitude_m} m · {new Date(item.planned_start).toLocaleString()}</small></div><button aria-label={`Remove ${item.sortie_code}`} onClick={() => setSorties((current) => current.filter((candidate) => candidate.localId !== item.localId))} type="button">Remove</button></article>)}</div>
      </div>}

      {step === 7 && <div className="mission-step">
        <div className="mission-step__heading"><ShieldCheck/><div><h2>Review & Create</h2><p>Confirm every relational record before the transaction is committed.</p></div></div>
        <div className="mission-review-layout">
          <SpatialWorkspaceMap height={440} layers={reviewLayers}/>
          <aside className="panel mission-review-summary">
            <span className="section-kicker">Mission readiness</span><h3>{details.title}</h3><p>{details.mission_code} · {site?.name}</p>
            <div style={{ marginBottom: "14px", padding: "10px 12px", background: "var(--surface-muted)", borderRadius: "var(--radius-md)" }}>
              <strong style={{ fontSize: "11px", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Scientific Objective Preview</strong>
              <MarkdownContent emptyText="No scientific objective recorded." value={details.objective}/>
            </div>
            <dl><div><dt>Coverage route</dt><dd>{coverage.length} vertices · {selectedPlots.length} contextual plots</dd></div><div><dt>Team</dt><dd>{2 + Number(Boolean(specialistId)) + supportIds.length} members</dd></div><div><dt>Aircraft</dt><dd>{selectedDrone?.name}</dd></div><div><dt>Sensors</dt><dd>{sensorIds.length}</dd></div><div><dt>Batteries</dt><dd>{batteryIds.length ? `${batteryIds.length} packs assigned` : "None assigned"}</dd></div><div><dt>Sorties</dt><dd>{sorties.length}</dd></div><div><dt>Initial status</dt><dd>Planned</dd></div></dl>
            <AppCallout
              description="Creation saves the mission, team, sorties, and ordered route waypoints securely."
              icon={<ShieldCheck size={18} />}
              title="Documented operations are ready"
              tone="success"
            />
          </aside>
        </div>
        {saveState.error && <AppCallout description={saveState.error} title="Mission was not created" tone="error" />}
      </div>}
    </section>

    <footer className="mission-journey-actions">
      <Button disabled={step === 0 || saveState.saving} icon={<ChevronLeft size={16}/>} onClick={() => setStep((current) => current - 1)} type="button" variant="outline">Back</Button>
      <span>Step {step + 1} of {steps.length}</span>
      {step < steps.length - 1
        ? <Button disabled={!validStep} onClick={() => setStep((current) => current + 1)} type="button">Continue <ChevronRight size={16}/></Button>
        : <Button disabled={saveState.saving} icon={<Check size={16}/>} onClick={() => void createMission()} type="button">{saveState.saving ? "Creating Mission…" : "Create Mission"}</Button>}
    </footer>
  </div>;
}
