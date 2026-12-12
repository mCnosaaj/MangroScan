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
import { operationsApi, type MissionResource } from "../../api/operations";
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
import {
  MISSION_VALIDATION_MESSAGES,
  endDatetimeMin,
  parseCoordinateInput,
  parseSurveyDateTime,
  todayDatetimeMin,
  validateMissionDetailsStep,
  validateSurveyName,
} from "../../utils/missionValidation";
import { AppCallout } from "../common/AppCallout";
import { Button } from "../common/Button";
import { LoadingState } from "../common/LoadingState";
import { GeometryEditorMap } from "../maps/GeometryEditorMap";
import { SpatialWorkspaceMap, type SpatialLayer } from "../maps/SpatialWorkspaceMap";
import { generateUuid } from "../../utils/uuid";
import { polygonProblem } from "../../utils/surveyGeometry";

const steps = [
  { label: "Select Survey Site", icon: MapPinned },
  { label: "Mission Details", icon: ClipboardList },
  { label: "Define Coverage", icon: MapPinned },
  { label: "Assign Team", icon: Users },
  { label: "Drone & Sensors", icon: Plane },
  { label: "Assign Batteries", icon: BatteryCharging },
  { label: "Plan flights", icon: CalendarClock },
  { label: "Review and create", icon: ShieldCheck },
];

interface SortieDraft {
  localId: string;
  sortie_code: string;
  objective: string;
  operator_user_id: string;
  drone_id: string;
  planned_start: string;
  altitude_m: string;
  speed_mps: string;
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
  speed_mps: "",
  flight_mode: "manual",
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

function siteCenterCoordinates(site?: PlanningSite): { latitude: string; longitude: string } {
  if (!site) return { latitude: "", longitude: "" };
  if (site.center?.type === "Point" && Array.isArray(site.center.coordinates) && site.center.coordinates.length >= 2) {
    const [lng, lat] = site.center.coordinates;
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { latitude: String(Number(lat.toFixed(6))), longitude: String(Number(lng.toFixed(6))) };
    }
  }
  const ring = site.boundaries?.[0]?.geometry?.coordinates?.[0];
  if (Array.isArray(ring) && ring.length > 1) {
    const points = ring.slice(0, -1);
    const avgLng = points.reduce((sum, [lng]) => sum + lng, 0) / points.length;
    const avgLat = points.reduce((sum, [, lat]) => sum + lat, 0) / points.length;
    if (Number.isFinite(avgLat) && Number.isFinite(avgLng)) {
      return { latitude: String(Number(avgLat.toFixed(6))), longitude: String(Number(avgLng.toFixed(6))) };
    }
  }
  return { latitude: "", longitude: "" };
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
  const [existingMissions, setExistingMissions] = useState<MissionResource[]>([]);
  const [loadingError, setLoadingError] = useState("");
  const [siteId, setSiteId] = useState(requestedSiteId);
  const [details, setDetails] = useState({
    mission_code: "",
    title: "",
    objective: "",
    planned_start: "",
    planned_end: "",
    latitude: "",
    longitude: "",
    coverage_target_ha: "",
    priority: "medium" as "low" | "medium" | "high" | "urgent",
    notes: "",
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [sortieErrors, setSortieErrors] = useState<Record<string, string>>({});
  const [badDateInput, setBadDateInput] = useState<{
    planned_start?: boolean;
    planned_end?: boolean;
    sortie_planned_start?: boolean;
  }>({});
  const [coverage, setCoverage] = useState<Coordinate[]>([]);
  const [coverageRings, setCoverageRings] = useState<number[][][]>([]);
  const [coverageConfirmed, setCoverageConfirmed] = useState(false);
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

  const clearFieldError = (key: string) => {
    setFieldErrors((current) => {
      if (!current[key] && !current.duplicate) return current;
      const next = { ...current };
      delete next[key];
      delete next.duplicate;
      return next;
    });
  };

  const setFieldError = (key: string, message?: string) => {
    setFieldErrors((current) => {
      if (!message) {
        if (!current[key] && !current.duplicate) return current;
        const next = { ...current };
        delete next[key];
        delete next.duplicate;
        return next;
      }
      return { ...current, [key]: message };
    });
  };

  const handlePlannedStartChange = (nextValue: string, isBadInput: boolean) => {
    setBadDateInput((current) => ({ ...current, planned_start: isBadInput }));
    setDetails((current) => ({ ...current, planned_start: nextValue }));

    if (isBadInput) {
      setFieldError("planned_start", MISSION_VALIDATION_MESSAGES.invalidDateTime);
      return;
    }

    if (!nextValue.trim()) {
      clearFieldError("planned_start");
      return;
    }

    const startCheck = parseSurveyDateTime(nextValue);
    setFieldError("planned_start", startCheck.valid ? undefined : startCheck.error);

    if (details.planned_end.trim() && !badDateInput.planned_end) {
      const endCheck = parseSurveyDateTime(details.planned_end);
      if (!endCheck.valid) {
        setFieldError("planned_end", endCheck.error);
      } else if (startCheck.valid && startCheck.date && endCheck.date && endCheck.date.getTime() <= startCheck.date.getTime()) {
        setFieldError("planned_end", MISSION_VALIDATION_MESSAGES.endBeforeStart);
      } else {
        setFieldError("planned_end", undefined);
      }
    }
  };

  const handlePlannedEndChange = (nextValue: string, isBadInput: boolean) => {
    setBadDateInput((current) => ({ ...current, planned_end: isBadInput }));
    setDetails((current) => ({ ...current, planned_end: nextValue }));

    if (isBadInput) {
      setFieldError("planned_end", MISSION_VALIDATION_MESSAGES.invalidDateTime);
      return;
    }

    if (!nextValue.trim()) {
      clearFieldError("planned_end");
      return;
    }

    const endCheck = parseSurveyDateTime(nextValue);
    if (!endCheck.valid) {
      setFieldError("planned_end", endCheck.error);
      return;
    }

    const startCheck = parseSurveyDateTime(details.planned_start);
    if (startCheck.valid && startCheck.date && endCheck.date && endCheck.date.getTime() <= startCheck.date.getTime()) {
      setFieldError("planned_end", MISSION_VALIDATION_MESSAGES.endBeforeStart);
      return;
    }

    setFieldError("planned_end", undefined);
  };

  const clearSortieError = (key: string) => {
    setSortieErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const handleSortieStartChange = (nextValue: string, isBadInput: boolean) => {
    setBadDateInput((current) => ({ ...current, sortie_planned_start: isBadInput }));
    setSortie((current) => ({ ...current, planned_start: nextValue }));

    if (isBadInput) {
      setSortieErrors((current) => ({ ...current, planned_start: MISSION_VALIDATION_MESSAGES.invalidDateTime }));
      return;
    }

    if (!nextValue.trim()) {
      clearSortieError("planned_start");
      return;
    }

    const check = parseSurveyDateTime(nextValue);
    setSortieErrors((current) => {
      const next = { ...current };
      if (check.valid || !check.error) {
        delete next.planned_start;
      } else {
        next.planned_start = check.error;
      }
      return next;
    });
  };

  useEffect(() => {
    void researcherWorkflowService.planningOptions()
      .then((data) => {
        setOptions(data);
        const resolvedSiteId = requestedSiteId || data.sites[0]?.site_id || "";
        setSiteId((current) => current || resolvedSiteId);
        const initialSite = data.sites.find((candidate) => candidate.site_id === resolvedSiteId);
        const coords = siteCenterCoordinates(initialSite);
        if (coords.latitude || coords.longitude) {
          setDetails((current) => (current.latitude || current.longitude
            ? current
            : { ...current, latitude: coords.latitude, longitude: coords.longitude }));
        }
        const currentResearcher = data.people.find((person) => person.user_id === profile?.id)
          ?? data.people.find((person) => person.role_code === "researcher");
        setResearcherId((current) => current || currentResearcher?.user_id || "");
      })
      .catch((error: unknown) => setLoadingError(error instanceof Error ? error.message : "Mission planning options are unavailable."));

    void operationsApi.listMissions({ per_page: 200 })
      .then((missions) => setExistingMissions(missions))
      .catch(() => undefined);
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
  const coverageGeometry = useMemo(() => {
    if (polygonProblem(coverage)) return null;
    const outline = polygonFromCoordinates(coverage);
    return { ...outline, coordinates: [...outline.coordinates, ...coverageRings] };
  }, [coverage, coverageRings]);
  const coverageFeature = useMemo(() => coverageGeometry
    ? feature(coverageGeometry, { name: "Mission coverage", selected: true }) : null, [coverageGeometry]);
  const exclusions = useMemo(() => contextFeatures.filter((item) => "boundary_type" in item.properties && item.properties.boundary_type === "exclusion"), [contextFeatures]);
  const sortieContext = useMemo(() => coverageFeature ? [coverageFeature, ...exclusions] : contextFeatures, [coverageFeature, contextFeatures, exclusions]);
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
    clearFieldError("siteId");
    const nextSite = options?.sites.find((candidate) => candidate.site_id === nextSiteId);
    const coords = siteCenterCoordinates(nextSite);
    setDetails((current) => ({
      ...current,
      latitude: coords.latitude,
      longitude: coords.longitude,
    }));
    setCoverage([]);
    setCoverageRings([]);
    setCoverageConfirmed(false);
    setCoverageSource("researcher_map");
    setSelectedPlots([]);
    setSorties([]);
    setSortie(newSortie());
  };

  const useMainBoundary = () => {
    const boundary = site?.boundaries.find((candidate) => candidate.boundary_type === "main");
    const ring = boundary?.geometry.coordinates[0];
    if (boundary && ring) {
      setCoverage(ring.slice(0, -1).map(([longitude, latitude]) => [longitude, latitude] as Coordinate));
      setCoverageRings(boundary.geometry.coordinates.slice(1));
      setCoverageConfirmed(true);
      setCoverageSource("researcher_map");
      clearFieldError("coverage");
    }
  };

  const useSelectedPlots = () => {
    if (!site || !selectedPlots.length) return;
    const nextCoverage = plotCoverage(site, selectedPlots);
    if (nextCoverage.length >= 3) {
      setCoverage(nextCoverage);
      setCoverageRings([]);
      setCoverageConfirmed(false);
      setCoverageSource("monitoring_plots");
      clearFieldError("coverage");
    }
  };

  const addSortie = () => {
    const nextErrors: Record<string, string> = {};
    if (!sortie.sortie_code.trim()) nextErrors.sortie_code = MISSION_VALIDATION_MESSAGES.required;
    if (!sortie.objective.trim()) nextErrors.objective = MISSION_VALIDATION_MESSAGES.required;
    if (!sortie.operator_user_id) nextErrors.operator_user_id = MISSION_VALIDATION_MESSAGES.required;
    if (!sortie.drone_id) nextErrors.drone_id = MISSION_VALIDATION_MESSAGES.required;
    const startCheck = badDateInput.sortie_planned_start
      ? { valid: false, error: MISSION_VALIDATION_MESSAGES.invalidDateTime, isoLocal: undefined }
      : parseSurveyDateTime(sortie.planned_start);
    if (!startCheck.valid && startCheck.error) nextErrors.planned_start = startCheck.error;
    if (sorties.some((item) => item.localId !== sortie.localId && item.sortie_code.trim().toUpperCase() === sortie.sortie_code.trim().toUpperCase())) {
      nextErrors.sortie_code = "Use a different code for each flight.";
    }
    if (sortie.flight_mode === "autonomous") {
      const altitude = Number(sortie.altitude_m);
      const speed = Number(sortie.speed_mps);
      if (!Number.isFinite(altitude) || altitude <= 0 || altitude > 999999.99) nextErrors.altitude_m = "Enter a positive altitude in meters.";
      if (sortie.speed_mps && (!Number.isFinite(speed) || speed <= 0 || speed > 999999.99)) nextErrors.speed_mps = "Enter a positive speed in meters per second.";
      if (sortie.route.length > 1000 || new Set(sortie.route.map((point) => point.join(","))).size < 2) {
        nextErrors.route = "Add between 2 and 1,000 waypoints with at least two distinct locations.";
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setSortieErrors(nextErrors);
      return;
    }

    const normalizedSortie = {
      ...sortie,
      planned_start: startCheck.isoLocal ?? sortie.planned_start,
    };
    setSortieErrors({});
    clearFieldError("sorties");
    setSorties((current) => current.some((item) => item.localId === sortie.localId)
      ? current.map((item) => item.localId === sortie.localId ? normalizedSortie : item)
      : [...current, normalizedSortie]);
    setSortie({
      ...newSortie(),
      operator_user_id: operatorId,
      drone_id: droneId,
      planned_start: normalizedSortie.planned_start,
      altitude_m: sortie.altitude_m,
    });
  };

  const validateCurrentStep = (targetStep: number, missionList: MissionResource[] = existingMissions): boolean => {
    const nextErrors: Record<string, string> = {};

    if (targetStep === 0) {
      if (!site) nextErrors.siteId = MISSION_VALIDATION_MESSAGES.required;
    } else if (targetStep === 1) {
      const detailErrors = validateMissionDetailsStep({
        siteId,
        mission_code: details.mission_code,
        title: details.title,
        objective: details.objective,
        planned_start: details.planned_start,
        planned_end: details.planned_end,
        badDateStart: badDateInput.planned_start,
        badDateEnd: badDateInput.planned_end,
        latitude: details.latitude,
        longitude: details.longitude,
        coverage_target_ha: details.coverage_target_ha,
        existingMissions: missionList,
      });
      Object.entries(detailErrors).forEach(([key, msg]) => {
        if (msg) nextErrors[key] = msg;
      });
    } else if (targetStep === 2) {
      if (!coverageGeometry || !coverageConfirmed) nextErrors.coverage = "Close and confirm the survey coverage.";
    } else if (targetStep === 3) {
      if (!researcherId) nextErrors.researcherId = MISSION_VALIDATION_MESSAGES.required;
      if (!operatorId) nextErrors.operatorId = MISSION_VALIDATION_MESSAGES.required;
      if (!specialistId) nextErrors.specialistId = MISSION_VALIDATION_MESSAGES.required;
    } else if (targetStep === 4) {
      if (!droneId) nextErrors.droneId = MISSION_VALIDATION_MESSAGES.required;
    } else if (targetStep === 6) {
      if (sorties.length === 0) nextErrors.sorties = MISSION_VALIDATION_MESSAGES.required;
    }

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleContinue = async () => {
    let missionsSnapshot = existingMissions;
    if (step === 1 && siteId) {
      try {
        missionsSnapshot = await operationsApi.listMissions({ per_page: 200, site_id: siteId });
        setExistingMissions(missionsSnapshot);
      } catch {
        // Fall back to preloaded mission list when network lookup is unavailable.
      }
    }
    if (!validateCurrentStep(step, missionsSnapshot)) return;
    setStep((current) => Math.min(steps.length - 1, current + 1));
  };

  const reviewLayers = useMemo<SpatialLayer[]>(() => {
    const layers = siteLayers(site);
    if (coverageFeature) {
      layers.push({
        id: "mission",
        label: "Planned mission coverage",
        features: [coverageFeature],
      });
    }
    const autonomous = sorties.filter((item) => item.flight_mode === "autonomous");
    if (autonomous.length) {
      layers.push({
        id: "flight",
        label: "Planned sortie routes",
        features: autonomous.map((item) => feature(
          { type: "LineString", coordinates: item.route },
          { name: item.sortie_code },
        )),
      });
    }
    return layers;
  }, [coverageFeature, site, sorties]);

  const createMission = async () => {
    setSaveState({ saving: false, error: "" });
    if (!site) {
      setFieldErrors({ siteId: MISSION_VALIDATION_MESSAGES.required });
      setStep(0);
      return;
    }

    let latestMissions = existingMissions;
    try {
      latestMissions = await operationsApi.listMissions({ per_page: 200, site_id: site.site_id });
      setExistingMissions(latestMissions);
    } catch {
      // Continue with client cache if offline or list endpoint temporarily unavailable.
    }

    const detailErrors = validateMissionDetailsStep({
      siteId: site.site_id,
      mission_code: details.mission_code,
      title: details.title,
      objective: details.objective,
      planned_start: details.planned_start,
      planned_end: details.planned_end,
      badDateStart: badDateInput.planned_start,
      badDateEnd: badDateInput.planned_end,
      latitude: details.latitude,
      longitude: details.longitude,
      coverage_target_ha: details.coverage_target_ha,
      existingMissions: latestMissions,
    });

    if (Object.keys(detailErrors).length > 0) {
      const errorMap: Record<string, string> = {};
      Object.entries(detailErrors).forEach(([key, msg]) => {
        if (msg) errorMap[key] = msg;
      });
      setFieldErrors(errorMap);
      setSaveState({
        saving: false,
        error: detailErrors.duplicate ?? "Please correct the highlighted mission details before saving.",
      });
      return;
    }

    if (!coverageGeometry || !coverageConfirmed || !researcherId || !operatorId || !specialistId || !droneId || sorties.length === 0) {
      setSaveState({ saving: false, error: MISSION_VALIDATION_MESSAGES.required });
      return;
    }

    const parsedStart = parseSurveyDateTime(details.planned_start);
    const parsedEnd = parseSurveyDateTime(details.planned_end);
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
        mission_code: details.mission_code.trim(),
        title: details.title.trim(),
        objective: details.objective.trim(),
        planned_start: parsedStart.isoLocal ?? details.planned_start,
        planned_end: parsedEnd.isoLocal ?? details.planned_end,
        priority: details.priority,
        notes: details.notes,
        coverage_target_ha: details.coverage_target_ha ? Number(details.coverage_target_ha) : undefined,
        coverage: { geometry: coverageGeometry, source: coverageSource },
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
          altitude_m: item.flight_mode === "autonomous" ? Number(item.altitude_m) : undefined,
          speed_mps: item.flight_mode === "autonomous" && item.speed_mps ? Number(item.speed_mps) : undefined,
          flight_mode: item.flight_mode,
          route: item.flight_mode === "autonomous" ? item.route : undefined,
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
        <label className="field">
          <span>Survey site <b>*</b></span>
          <select aria-invalid={Boolean(fieldErrors.siteId)} aria-label="Survey site" value={siteId} onChange={(event) => selectSite(event.target.value)}>
            <option value="">Select a registered site</option>
            {options.sites.map((candidate) => <option key={candidate.site_id} value={candidate.site_id}>{candidate.site_code} · {candidate.name}</option>)}
          </select>
          {fieldErrors.siteId ? <small className="app-field__error" role="alert">{fieldErrors.siteId}</small> : null}
        </label>
        {site ? <div className="site-selection-grid">
          <SpatialWorkspaceMap height={390} layers={siteLayers(site)}/>
          <aside className="panel mission-context-card">
            <span className="section-kicker">Selected site</span><h3>{site.name}</h3><strong>{site.area_hectares ?? 0} hectares</strong>
            <dl><div><dt>Location</dt><dd>{site.location || "Not recorded"}</dd></div><div><dt>Boundaries</dt><dd>{site.boundaries.length}</dd></div><div><dt>Monitoring plots</dt><dd>{site.plots.length}</dd></div><div><dt>Latest mission</dt><dd>{site.latest_mission?.mission_code ?? "No prior mission"}</dd></div><div><dt>Access</dt><dd>{site.access_notes || "No special access notes"}</dd></div></dl>
          </aside>
        </div> : <div className="contextual-empty"><strong>Select a survey site</strong><p>The site map, boundaries, plots, access notes, and latest mission will appear here.</p></div>}
      </div>}

      {step === 1 && <div className="mission-step">
        <div className="mission-step__heading"><ClipboardList/><div><h2>Mission Details</h2><p>Define the scientific objective, schedule, GPS reference coordinates, and target coverage.</p></div></div>
        {fieldErrors.duplicate ? <AppCallout description={fieldErrors.duplicate} title="Duplicate survey mission" tone="error" /> : null}
        <div className="form-grid">
          <label className="field">
            <span>Mission code <b>*</b></span>
            <input
              aria-invalid={Boolean(fieldErrors.mission_code)}
              aria-label="Mission code"
              required
              value={details.mission_code}
              onChange={(event) => {
                clearFieldError("mission_code");
                setDetails({ ...details, mission_code: event.target.value });
              }}
            />
            {fieldErrors.mission_code ? <small className="app-field__error" role="alert">{fieldErrors.mission_code}</small> : null}
          </label>
          <label className="field">
            <span>Mission title <b>*</b></span>
            <input
              aria-invalid={Boolean(fieldErrors.title)}
              aria-label="Mission title"
              required
              value={details.title}
              onChange={(event) => {
                clearFieldError("title");
                const nextTitle = event.target.value;
                setDetails({ ...details, title: nextTitle });
                if (nextTitle.trim()) {
                  setFieldError("title", validateSurveyName(nextTitle));
                }
              }}
            />
            {fieldErrors.title ? <small className="app-field__error" role="alert">{fieldErrors.title}</small> : null}
          </label>
          <div className="field field--wide">
            <span>Scientific objective <b>*</b></span>
            <RichTextEditor
              ariaLabel="Mission objective"
              className={fieldErrors.objective ? "rich-text-editor--error" : ""}
              compact
              id="mission-objective"
              maxLength={10_000}
              onChange={(value) => {
                clearFieldError("objective");
                setDetails({ ...details, objective: value });
              }}
              placeholder="Define the scientific purpose, hypotheses, and protocol targets…"
              value={details.objective}
            />
            {fieldErrors.objective ? <small className="app-field__error" role="alert">{fieldErrors.objective}</small> : null}
          </div>
          <label className="field">
            <span>Planned start <b>*</b></span>
            <input
              aria-invalid={Boolean(fieldErrors.planned_start)}
              aria-label="Planned start"
              min={todayDatetimeMin()}
              required
              type="datetime-local"
              value={details.planned_start}
              onBlur={(event) => handlePlannedStartChange(event.target.value, event.currentTarget.validity.badInput)}
              onChange={(event) => handlePlannedStartChange(event.target.value, event.currentTarget.validity.badInput)}
              onInput={(event) => handlePlannedStartChange(event.currentTarget.value, event.currentTarget.validity.badInput)}
            />
            {fieldErrors.planned_start ? <small className="app-field__error" role="alert">{fieldErrors.planned_start}</small> : null}
          </label>
          <label className="field">
            <span>Planned end <b>*</b></span>
            <input
              aria-invalid={Boolean(fieldErrors.planned_end)}
              aria-label="Planned end"
              min={endDatetimeMin(details.planned_start)}
              required
              type="datetime-local"
              value={details.planned_end}
              onBlur={(event) => handlePlannedEndChange(event.target.value, event.currentTarget.validity.badInput)}
              onChange={(event) => handlePlannedEndChange(event.target.value, event.currentTarget.validity.badInput)}
              onInput={(event) => handlePlannedEndChange(event.currentTarget.value, event.currentTarget.validity.badInput)}
            />
            {fieldErrors.planned_end ? <small className="app-field__error" role="alert">{fieldErrors.planned_end}</small> : null}
          </label>
          <label className="field">
            <span>GPS Latitude <b>*</b></span>
            <input
              aria-invalid={Boolean(fieldErrors.latitude)}
              aria-label="Latitude"
              inputMode="decimal"
              placeholder="e.g. 9.074296"
              required
              type="text"
              value={details.latitude}
              onChange={(event) => {
                const nextLat = event.target.value;
                setDetails({ ...details, latitude: nextLat });
                if (nextLat.trim()) {
                  const res = parseCoordinateInput(nextLat, "lat");
                  setFieldError("latitude", res.valid ? undefined : res.error);
                } else {
                  clearFieldError("latitude");
                }
              }}
            />
            {fieldErrors.latitude ? <small className="app-field__error" role="alert">{fieldErrors.latitude}</small> : null}
          </label>
          <label className="field">
            <span>GPS Longitude <b>*</b></span>
            <input
              aria-invalid={Boolean(fieldErrors.longitude)}
              aria-label="Longitude"
              inputMode="decimal"
              placeholder="e.g. 123.154055"
              required
              type="text"
              value={details.longitude}
              onChange={(event) => {
                const nextLng = event.target.value;
                setDetails({ ...details, longitude: nextLng });
                if (nextLng.trim()) {
                  const res = parseCoordinateInput(nextLng, "lng");
                  setFieldError("longitude", res.valid ? undefined : res.error);
                } else {
                  clearFieldError("longitude");
                }
              }}
            />
            {fieldErrors.longitude ? <small className="app-field__error" role="alert">{fieldErrors.longitude}</small> : null}
          </label>
          <label className="field">
            <span>Target coverage (ha)</span>
            <input
              aria-invalid={Boolean(fieldErrors.coverage_target_ha)}
              min=".01"
              step=".01"
              type="number"
              value={details.coverage_target_ha}
              onChange={(event) => {
                clearFieldError("coverage_target_ha");
                setDetails({ ...details, coverage_target_ha: event.target.value });
              }}
            />
            {fieldErrors.coverage_target_ha ? <small className="app-field__error" role="alert">{fieldErrors.coverage_target_ha}</small> : null}
          </label>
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
        <div className="coverage-toolbar"><div className="coverage-toolbar__actions"><Button disabled={!site?.boundaries.some((boundary) => boundary.boundary_type === "main")} onClick={useMainBoundary} type="button" variant="outline">Use entire site boundary</Button><Button disabled={!selectedPlots.length} onClick={useSelectedPlots} type="button" variant="outline">Use selected plots as coverage</Button></div></div>
        <GeometryEditorMap contextFeatures={contextFeatures} label="Mission coverage" mode="polygon"
          confirmed={coverageConfirmed} onConfirm={() => { clearFieldError("coverage"); setCoverageConfirmed(true); }}
          onChange={(next) => { clearFieldError("coverage"); setCoverage(next); setCoverageConfirmed(false); setCoverageSource("researcher_map"); }} value={coverage}/>
        {fieldErrors.coverage ? <small className="app-field__error" role="alert">{fieldErrors.coverage}</small> : null}
        <div className="mission-choice-section"><strong>Monitoring plots included</strong><small className="mission-choice-section__hint">Selected plots are highlighted on the map and can be used as the mission coverage.</small><div className="select-card-grid">{site?.plots.map((plot) => <label className={`select-card ${selectedPlots.includes(plot.plot_id) ? "selected" : ""}`} key={plot.plot_id}><input checked={selectedPlots.includes(plot.plot_id)} onChange={(event) => setSelectedPlots((current) => event.target.checked ? [...current, plot.plot_id] : current.filter((id) => id !== plot.plot_id))} type="checkbox"/><span className="choice-card__box"><Check size={13}/></span><span><strong>{plot.plot_code}</strong><small>{plot.name} · {plot.area_square_meters ?? 0} m²</small></span></label>)}</div></div>
      </div>}

      {step === 3 && <div className="mission-step">
        <div className="mission-step__heading"><Users/><div><h2>Assign Team</h2><p>Connect accountable organization users to mission roles.</p></div></div>
        <div className="form-grid">
          <label className="field">
            <span>Lead Researcher <b>*</b></span>
            <select aria-invalid={Boolean(fieldErrors.researcherId)} aria-label="Lead Researcher" value={researcherId} onChange={(event) => { clearFieldError("researcherId"); setResearcherId(event.target.value); }}>
              {researchers.map((person) => <option key={person.user_id} value={person.user_id}>{person.user_id === profile?.id ? `${person.name} (Myself)` : person.name}</option>)}
            </select>
            {fieldErrors.researcherId ? <small className="app-field__error" role="alert">{fieldErrors.researcherId}</small> : null}
          </label>
          <label className="field">
            <span>Drone Operator <b>*</b></span>
            <select aria-invalid={Boolean(fieldErrors.operatorId)} aria-label="Drone Operator" value={operatorId} onChange={(event) => { clearFieldError("operatorId"); setOperatorId(event.target.value); }}>
              <option value="">Select operator</option>
              {operators.map((person) => <option key={person.user_id} value={person.user_id}>{person.name}</option>)}
            </select>
            {fieldErrors.operatorId ? <small className="app-field__error" role="alert">{fieldErrors.operatorId}</small> : null}
          </label>
          <label className="field">
            <span>Environmental Specialist <b>*</b></span>
            <select aria-invalid={Boolean(fieldErrors.specialistId)} aria-label="Environmental Specialist" required value={specialistId} onChange={(event) => { clearFieldError("specialistId"); setSpecialistId(event.target.value); }}>
              <option value="">Select specialist</option>
              {specialists.map((person) => <option key={person.user_id} value={person.user_id}>{person.name}</option>)}
            </select>
            {fieldErrors.specialistId ? <small className="app-field__error" role="alert">{fieldErrors.specialistId}</small> : null}
          </label>
          <div className="field field--wide"><span>Observers / supporting members</span><div className="select-card-grid">{options.people.filter((person) => ![researcherId, operatorId, specialistId].includes(person.user_id)).map((person) => <label className={`select-card ${supportIds.includes(person.user_id) ? "selected" : ""}`} key={person.user_id}><input checked={supportIds.includes(person.user_id)} onChange={(event) => setSupportIds((current) => event.target.checked ? [...current, person.user_id] : current.filter((id) => id !== person.user_id))} type="checkbox"/><span className="choice-card__box"><Check size={13}/></span><span><strong>{person.name}</strong><small>{person.role_name}</small></span></label>)}</div></div>
        </div>
      </div>}

      {step === 4 && <div className="mission-step">
        <div className="mission-step__heading"><Plane/><div><h2>Assign Drone & Sensors</h2><p>Only organization equipment with compatible sensor mounting is available.</p></div></div>
        <div className="resource-card-grid">{options.drones.map((drone) => <button className={`resource-card ${droneId === drone.drone_id ? "selected" : ""}`} disabled={drone.status !== "available"} key={drone.drone_id} onClick={() => { clearFieldError("droneId"); setDroneId(drone.drone_id); }} type="button"><Plane/><span><strong>{drone.name}</strong><small>{drone.asset_code} · {drone.model ?? "Model not recorded"}</small></span><em>{drone.status}</em></button>)}</div>
        {fieldErrors.droneId ? <small className="app-field__error" role="alert">{fieldErrors.droneId}</small> : null}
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
        <div className="mission-step__heading"><CalendarClock/><div><h2>Plan flights</h2><p>Assign an operator and aircraft to each flight.</p></div></div>
        <div className="form-grid">
          <label className="field">
            <span>Sortie code <b>*</b></span>
            <input aria-invalid={Boolean(sortieErrors.sortie_code)} aria-label="Sortie code" value={sortie.sortie_code} onChange={(event) => { clearSortieError("sortie_code"); setSortie({ ...sortie, sortie_code: event.target.value }); }}/>
            {sortieErrors.sortie_code ? <small className="app-field__error" role="alert">{sortieErrors.sortie_code}</small> : null}
          </label>
          <label className="field">
            <span>Assigned operator <b>*</b></span>
            <select aria-invalid={Boolean(sortieErrors.operator_user_id)} aria-label="Sortie operator" value={sortie.operator_user_id} onChange={(event) => { clearSortieError("operator_user_id"); setSortie({ ...sortie, operator_user_id: event.target.value }); }}><option value="">Select operator</option>{operators.filter((person) => person.user_id === operatorId || supportIds.includes(person.user_id)).map((person) => <option key={person.user_id} value={person.user_id}>{person.name}</option>)}</select>
            {sortieErrors.operator_user_id ? <small className="app-field__error" role="alert">{sortieErrors.operator_user_id}</small> : null}
          </label>
          <div className="field field--wide">
            <span>Flight objective <b>*</b></span>
            <RichTextEditor
              ariaLabel="Flight objective"
              className={sortieErrors.objective ? "rich-text-editor--error" : ""}
              compact
              id="sortie-objective"
              maxLength={5_000}
              onChange={(value) => { clearSortieError("objective"); setSortie({ ...sortie, objective: value }); }}
              placeholder="Flight goals, sensor passes, and coverage specifics…"
              value={sortie.objective}
            />
            {sortieErrors.objective ? <small className="app-field__error" role="alert">{sortieErrors.objective}</small> : null}
          </div>
          <label className="field">
            <span>Planned drone <b>*</b></span>
            <select aria-invalid={Boolean(sortieErrors.drone_id)} aria-label="Sortie drone" value={sortie.drone_id} onChange={(event) => { clearSortieError("drone_id"); setSortie({ ...sortie, drone_id: event.target.value }); }}><option value="">Select drone</option>{options.drones.filter((drone) => drone.drone_id === droneId).map((drone) => <option key={drone.drone_id} value={drone.drone_id}>{drone.name}</option>)}</select>
            {sortieErrors.drone_id ? <small className="app-field__error" role="alert">{sortieErrors.drone_id}</small> : null}
          </label>
          <label className="field">
            <span>Planned start <b>*</b></span>
            <input
              aria-invalid={Boolean(sortieErrors.planned_start)}
              aria-label="Sortie planned start"
              min={todayDatetimeMin()}
              type="datetime-local"
              value={sortie.planned_start}
              onBlur={(event) => handleSortieStartChange(event.target.value, event.currentTarget.validity.badInput)}
              onChange={(event) => handleSortieStartChange(event.target.value, event.currentTarget.validity.badInput)}
              onInput={(event) => handleSortieStartChange(event.currentTarget.value, event.currentTarget.validity.badInput)}
            />
            {sortieErrors.planned_start ? <small className="app-field__error" role="alert">{sortieErrors.planned_start}</small> : null}
          </label>
          <label className="field"><span>Flight mode</span><select aria-label="Flight mode" value={sortie.flight_mode} onChange={(event) => {
            setSortieErrors({});
            setSortie({ ...sortie, flight_mode: event.target.value as SortieDraft["flight_mode"] });
          }}><option value="manual">Manual</option><option value="autonomous">Autonomous planning</option></select></label>
          {sortie.flight_mode === "autonomous" && <><label className="field">
            <span>Altitude (meters) <b>*</b></span>
            <input aria-invalid={Boolean(sortieErrors.altitude_m)} aria-label="Sortie altitude" min="0.01" max="999999.99" step="0.01" type="number" value={sortie.altitude_m} onChange={(event) => { clearSortieError("altitude_m"); setSortie({ ...sortie, altitude_m: event.target.value }); }}/>
            {sortieErrors.altitude_m ? <small className="app-field__error" role="alert">{sortieErrors.altitude_m}</small> : null}
          </label>
          <label className="field"><span>Speed (meters per second)</span>
            <input aria-invalid={Boolean(sortieErrors.speed_mps)} min="0.01" max="999999.99" step="0.01" type="number" value={sortie.speed_mps}
              onChange={(event) => { clearSortieError("speed_mps"); setSortie({ ...sortie, speed_mps: event.target.value }); }}/>
            {sortieErrors.speed_mps && <small className="app-field__error" role="alert">{sortieErrors.speed_mps}</small>}
          </label></>}
        </div>
        {sortie.flight_mode === "manual" ? <section aria-label="Manual flight coverage">
          <p>Use the approved mission coverage as the operating area. The pilot controls the drone throughout the flight.</p>
          <SpatialWorkspaceMap height={330} showDetectionLegend={false} layers={[
            { id: "mission", label: "Mission coverage", features: coverageFeature ? [coverageFeature] : [] },
            { id: "exclusion", label: "Recorded no-fly zones", features: exclusions },
          ]}/>
        </section> : <section aria-label="Autonomous route plan">
          <p>Planning only. MangroScan saves the ordered route for review. Use the aircraft’s flight software for execution.{exclusions.length ? " Recorded no-fly zones are outlined in red." : ""}</p>
          <GeometryEditorMap key={sortie.localId} contextFeatures={sortieContext} label="Ordered waypoints" mode="line"
            onChange={(route) => { clearSortieError("route"); setSortie({ ...sortie, route }); }} value={sortie.route}/>
        </section>}
        {sortieErrors.route ? <small className="app-field__error" role="alert">{sortieErrors.route}</small> : null}
        <Button icon={<Plus size={16}/>} onClick={addSortie} type="button">{sorties.some((item) => item.localId === sortie.localId) ? "Save flight plan" : "Add planned flight"}</Button>
        {fieldErrors.sorties ? <small className="app-field__error" role="alert">{fieldErrors.sorties}</small> : null}
        <div className="planned-sorties">{sorties.map((item, index) => <article key={item.localId}>
          <span>{index + 1}</span><div><strong>{item.sortie_code}</strong><small>{item.objective}</small>
          <small>{item.flight_mode === "manual" ? "Manual · Mission coverage" : `Autonomous plan · ${item.route.length} waypoints · ${item.altitude_m} m`} · {new Date(item.planned_start).toLocaleString()}</small></div>
          <Button aria-label={`Edit ${item.sortie_code}`} size="sm" variant="ghost" type="button" onClick={() => { setSortieErrors({}); setSortie(item); }}>Edit</Button>
          <Button aria-label={`Remove ${item.sortie_code}`} size="sm" variant="ghost" type="button" onClick={() => setSorties((current) => current.filter((candidate) => candidate.localId !== item.localId))}>Remove</Button>
        </article>)}</div>
      </div>}

      {step === 7 && <div className="mission-step">
        <div className="mission-step__heading"><ShieldCheck/><div><h2>Review and create</h2><p>Review the schedule, coverage, team and flight plans before saving.</p></div></div>
        <div className="mission-review-layout">
          <SpatialWorkspaceMap height={440} layers={reviewLayers} showDetectionLegend={false}/>
          <aside className="panel mission-review-summary">
            <span className="section-kicker">Mission readiness</span><h3>{details.title}</h3><p>{details.mission_code} · {site?.name}</p>
            <div style={{ marginBottom: "14px", padding: "10px 12px", background: "var(--surface-muted)", borderRadius: "var(--radius-md)" }}>
              <strong style={{ fontSize: "11px", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Scientific Objective Preview</strong>
              <MarkdownContent emptyText="No scientific objective recorded." value={details.objective}/>
            </div>
            <dl>
              <div><dt>Schedule</dt><dd>{details.planned_start} → {details.planned_end}</dd></div>
              <div><dt>GPS coordinates</dt><dd>{details.latitude}, {details.longitude}</dd></div>
              <div><dt>Coverage</dt><dd>{coverage.length} vertices · {selectedPlots.length} selected plots</dd></div>
              <div><dt>Team</dt><dd>{2 + Number(Boolean(specialistId)) + supportIds.length} members</dd></div>
              <div><dt>Aircraft</dt><dd>{selectedDrone?.name}</dd></div>
              <div><dt>Sensors</dt><dd>{sensorIds.length}</dd></div>
              <div><dt>Batteries</dt><dd>{batteryIds.length ? `${batteryIds.length} packs assigned` : "None assigned"}</dd></div>
              <div><dt>Sorties</dt><dd>{sorties.length}</dd></div>
              <div><dt>Initial status</dt><dd>Planned</dd></div>
            </dl>
            <AppCallout
              description="Creation saves the mission, team, sorties, and ordered route waypoints securely."
              icon={<ShieldCheck size={18} />}
              title="All required assignments are complete"
              tone="success"
            />
          </aside>
        </div>
        {saveState.error && <AppCallout description={saveState.error} title="Mission was not created" tone="error" />}
      </div>}
    </section>

    <footer className="mission-journey-actions">
      <Button disabled={step === 0 || saveState.saving} icon={<ChevronLeft size={16}/>} onClick={() => { setFieldErrors({}); setStep((current) => current - 1); }} type="button" variant="outline">Back</Button>
      <span>Step {step + 1} of {steps.length}</span>
      {step < steps.length - 1
        ? <Button onClick={() => void handleContinue()} type="button">Continue <ChevronRight size={16}/></Button>
        : <Button disabled={saveState.saving} icon={<Check size={16}/>} onClick={() => void createMission()} type="button">{saveState.saving ? "Creating Mission…" : "Create Mission"}</Button>}
    </footer>
  </div>;
}
