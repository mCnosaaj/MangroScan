import {
  AlertTriangle,
  ArrowRight,
  Box,
  Calendar,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Cpu,
  Database,
  ExternalLink,
  Eye,
  Layers,
  Leaf,
  LoaderCircle,
  MapPin,
  MapPinned,
  Percent,
  Plane,
  RefreshCw,
  RotateCcw,
  Ruler,
  SlidersHorizontal,
  Sparkles,
  Scan,
  TreePine,
  Video,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AnalysisCharts } from "../../components/analysis/AnalysisCharts";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { PageHeader } from "../../components/common/PageHeader";
import { RowActionsMenu } from "../../components/common/RowActionsMenu";
import { StatusBadge } from "../../components/common/StatusBadge";
import { TablePagination } from "../../components/common/TablePagination";
import { DetectionVisualInspector } from "../../components/evidence/DetectionVisualInspector";
import { SpatialWorkspaceMap, type SpatialLayer } from "../../components/maps/SpatialWorkspaceMap";
import { hardwareApi } from "../../api/hardware";
import { mediaApi } from "../../api/media";
import { operationsApi } from "../../api/operations";
import { useAuth } from "../../context/AuthContext";
import { queryClient } from "../../lib/queryClient";
import { queryKeys, STALE_TIME } from "../../lib/queryKeys";
import {
  getAnalysisPayload,
  getResearcherAnalysisScopes,
  invalidateAnalysisCache,
  type AnalysisFilters,
  type AnalysisKind,
  type AnalysisPayload,
  type AnalysisRecord,
  type ResearcherAnalysisMission,
  type ResearcherAnalysisScope,
} from "../../services/analyticsService";
import {
  formatBboxCoords,
  formatVideoSegmentLabel,
  parseBoundingBoxMeta,
} from "../../utils/detectionEvidence";
import "../../styles/analysis-workspace.css";

const COPY: Record<AnalysisKind, {
  eyebrow: string;
  title: string;
  description: string;
  resultLabel: string;
  layerId: string;
  countKey: string;
}> = {
  "tree-detection": {
    eyebrow: "Analysis · Detection",
    title: "Tree Detection & Counting",
    description: "Interpret georeferenced detections, counts, density, confidence, and validation evidence within a mission.",
    resultLabel: "Detected tree",
    layerId: "tree",
    countKey: "tree_detection",
  },
  "species-classification": {
    eyebrow: "Analysis · Species",
    title: "Species Classification",
    description: "Compare final and alternative species predictions without losing mission, model, or source provenance.",
    resultLabel: "Species result",
    layerId: "species",
    countKey: "species_classification",
  },
  "canopy-height": {
    eyebrow: "Analysis · Structure",
    title: "Canopy Height Estimation",
    description: "Explore canopy-height estimates, methods, sensors, ground truth, and error within approved mission data.",
    resultLabel: "Height estimate",
    layerId: "height",
    countKey: "canopy_height",
  },
  "age-approximation": {
    eyebrow: "Analysis · Approximation",
    title: "Age Approximation",
    description: "Review approximate age ranges, growth-model assumptions, and reference evidence. Values are not exact biological ages.",
    resultLabel: "Approximate age",
    layerId: "age",
    countKey: "age_approximation",
  },
};

const MISSING_COPY: Record<string, string> = {
  missing_site_boundary: "The survey site has no boundary. Add a boundary before interpreting spatial coverage.",
  missing_approved_flights: "No flight is approved for processing. Complete flight review before treating results as mission evidence.",
  missing_processing_results: "No completed processing job exists for this mission.",
  missing_mission_coverage: "No photogrammetry coverage extent is available yet.",
  missing_tree_detection_results: "Tree-detection processing has not produced mission results.",
  missing_species_classification_results: "Species classification has not produced mission results.",
  missing_canopy_height_results: "Canopy-height processing has not produced mission results.",
  missing_age_approximation_results: "Age approximation has not produced mission results.",
};

const resultTab: Record<AnalysisKind, string> = {
  "tree-detection": "detection",
  "species-classification": "species",
  "canopy-height": "height",
  "age-approximation": "age",
};

const asNumber = (value: string | null, fallback: number) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};
const pct = (value: number | null) => {
  const parsed = value == null ? null : Number(value);
  return parsed == null || !Number.isFinite(parsed) ? "—" : `${(parsed * 100).toFixed(1)}%`;
};
const fixed = (value: number | string | null | undefined, unit = "") => {
  const parsed = value == null || value === "" ? null : Number(value);
  return parsed == null || !Number.isFinite(parsed) ? "N/A" : `${parsed.toFixed(2)}${unit}`;
};

const AVAILABILITY_META: Record<string, { label: string; badge: string; tone: "neutral" | "info" | "warn" | "success" }> = {
  no_lidar_dataset: {
    label: "No LiDAR dataset available",
    badge: "Unavailable",
    tone: "warn",
  },
  awaiting_processing: {
    label: "Dataset awaiting processing",
    badge: "Queued",
    tone: "info",
  },
  processing_in_progress: {
    label: "Processing in progress",
    badge: "Running",
    tone: "info",
  },
  processing_failed: {
    label: "Processing failed",
    badge: "Failed",
    tone: "warn",
  },
  measurements_available: {
    label: "Measurements available",
    badge: "Ready",
    tone: "success",
  },
  partial_measurements: {
    label: "Partial measurements available",
    badge: "Partial",
    tone: "info",
  },
  species_identification_required: {
    label: "Species identification required",
    badge: "Species needed",
    tone: "warn",
  },
  growth_model_unavailable: {
    label: "Applicable growth model unavailable",
    badge: "Model needed",
    tone: "warn",
  },
  validation_pending: {
    label: "Validation pending",
    badge: "Unvalidated",
    tone: "info",
  },
  validated_available: {
    label: "Validated results available",
    badge: "Validated",
    tone: "success",
  },
};

const ALL_KINDS: Array<{ id: AnalysisKind; label: string; icon: typeof TreePine; requiresLidar?: boolean }> = [
  { id: "tree-detection", label: "Tree Detection & Counting", icon: TreePine },
  { id: "species-classification", label: "Species Classification", icon: Leaf },
  { id: "canopy-height", label: "Canopy Height Estimation", icon: Ruler, requiresLidar: true },
  { id: "age-approximation", label: "Age Approximation", icon: Calendar, requiresLidar: true },
];

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => undefined);
  };

  return (
    <button
      type="button"
      className={`ca-copy-btn ${copied ? "ca-copy-btn--success" : ""}`}
      onClick={handleCopy}
      title={copied ? "Copied!" : label}
      aria-label={label}
      style={{ padding: "2px 4px", border: "none", background: "transparent", cursor: "pointer", display: "inline-flex", alignItems: "center" }}
    >
      {copied ? <Check size={12} style={{ color: "#10b981" }} /> : <Copy size={12} style={{ color: "var(--text-muted)" }} />}
    </button>
  );
}

function AnalysisLoadingSkeleton() {
  return (
    <div className="analysis-skeleton" aria-label="Loading analysis evidence">
      <div className="analysis-skeleton__strip">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="analysis-skeleton__strip-card"><i /><b /><em /></div>
        ))}
      </div>
      <div className="analysis-skeleton__metrics">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="analysis-skeleton__metric-card"><i /><b /><em /></div>
        ))}
      </div>
      <div className="analysis-skeleton__map">
        <div className="analysis-skeleton__map-shimmer" />
        <div className="analysis-skeleton__map-badge">
          <LoaderCircle className="button__spinner" size={16} />
          <span>Rendering spatial analysis layer…</span>
        </div>
      </div>
      <div className="analysis-skeleton__table">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="analysis-skeleton__table-row">
            <span style={{ width: "65%" }} />
            <span style={{ width: "80%" }} />
            <span style={{ width: "45%" }} />
            <span style={{ width: "90%" }} />
            <span style={{ width: "50%" }} />
          </div>
        ))}
      </div>
    </div>
  );
}

function MissionCard({
  mission,
  kind,
  onSelect,
}: {
  mission: ResearcherAnalysisMission;
  kind: AnalysisKind;
  onSelect: () => void;
}) {
  const count = mission.result_counts[COPY[kind].countKey] ?? 0;
  return (
    <article className="panel analysis-mission-card">
      <header>
        <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          <MapPin size={12} /> {mission.site_name}
        </span>
        <StatusBadge status={mission.mission_status} />
      </header>
      <h3>{mission.mission_title}</h3>
      <p style={{ display: "flex", alignItems: "center", gap: "6px" }}>
        <strong>{mission.mission_code}</strong> &bull; {new Date(mission.planned_start).toLocaleDateString()}
      </p>
      <dl>
        <div>
          <dt>Available results</dt>
          <dd>{count.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Flights</dt>
          <dd>{mission.flights.length}</dd>
        </div>
        <div>
          <dt>Coverage</dt>
          <dd>{mission.coverage_completed_ha ?? 0} ha</dd>
        </div>
      </dl>
      <Button disabled={!count} onClick={onSelect} variant={count ? "primary" : "outline"}>
        {count ? "Select mission" : "Results not ready"} <ArrowRight size={15} />
      </Button>
    </article>
  );
}

export function AIAnalysisPage() {
  const { profile } = useAuth();
  const canListJobs = Boolean(profile?.permissions.includes("processing_jobs.manage"));
  const canReadMedia = Boolean(profile?.permissions.includes("media.read"));
  const location = useLocation();
  const segment = location.pathname.split("/").at(-1) as AnalysisKind;
  const kind: AnalysisKind = segment in COPY ? segment : "tree-detection";
  const copy = COPY[kind];
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const cachedScope = queryClient.getQueryData<ResearcherAnalysisScope>(["analysis-scopes"]);
  const [scope, setScope] = useState<ResearcherAnalysisScope | null>(cachedScope ?? null);
  const [scopeError, setScopeError] = useState("");
  const [scopeLoading, setScopeLoading] = useState(!cachedScope);
  const [error, setError] = useState("");
  const [hasLidarSensor, setHasLidarSensor] = useState<boolean | null>(null);
  const [inspectedRecord, setInspectedRecord] = useState<AnalysisRecord | null>(null);

  const siteId = searchParams.get("site") ?? "";
  const missionId = searchParams.get("mission") ?? "";
  const flightId = searchParams.get("flight") ?? "";
  const modelVersionId = searchParams.get("modelVersion") ?? "";
  const dateFrom = searchParams.get("from") ?? "";
  const dateTo = searchParams.get("to") ?? "";
  const validationStatus = searchParams.get("validation") ?? "";
  const speciesFilter = searchParams.get("species") ?? "";
  const confidenceMin = searchParams.get("confidenceMin") ?? "";
  const confidenceMax = searchParams.get("confidenceMax") ?? "";
  const page = asNumber(searchParams.get("page"), 1);
  const pageSize = asNumber(searchParams.get("pageSize"), 25);

  const analysisFilters = useMemo<AnalysisFilters>(() => ({
    missionId,
    flightId: flightId || undefined,
    modelVersionId: modelVersionId || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    validationStatus: validationStatus || undefined,
    speciesFilter: speciesFilter || undefined,
    confidenceMin: confidenceMin ? Number(confidenceMin) / 100 : undefined,
    confidenceMax: confidenceMax ? Number(confidenceMax) / 100 : undefined,
    page,
    pageSize,
  }), [confidenceMax, confidenceMin, dateFrom, dateTo, flightId, missionId, modelVersionId, page, pageSize, speciesFilter, validationStatus]);

  const cachedPayload = missionId
    ? queryClient.getQueryData<AnalysisPayload>(["analysis-payload", kind, analysisFilters, canListJobs, canReadMedia])
    : undefined;
  const [rawPayload, setPayload] = useState<AnalysisPayload | null>(cachedPayload ?? null);
  const payload = rawPayload?.kind === kind ? rawPayload : (cachedPayload ?? null);
  const [loading, setLoading] = useState(Boolean(missionId && !cachedPayload));

  const loadScopes = (forceRefresh = false) => {
    const existing = forceRefresh ? undefined : queryClient.getQueryData<ResearcherAnalysisScope>(["analysis-scopes"]);
    if (!existing) setScopeLoading(true);
    setScopeError("");
    void (forceRefresh ? queryClient.invalidateQueries({ queryKey: ["analysis-scopes"] }) : Promise.resolve())
      .then(() => getResearcherAnalysisScopes())
      .then(setScope)
      .catch((failure: unknown) => setScopeError(failure instanceof Error ? failure.message : "Analysis scopes unavailable"))
      .finally(() => setScopeLoading(false));
  };
  useEffect(() => { loadScopes(false); }, []);

  // Check hardware drones AND imported E57 sensor datasets for LiDAR availability.
  useEffect(() => {
    if (!missionId) {
      setHasLidarSensor(null);
      return;
    }
    let current = true;
    void (async () => {
      try {
        const [flights, datasets] = await Promise.all([
          queryClient.fetchQuery({
            queryKey: queryKeys.missions.flights(missionId),
            queryFn: () => operationsApi.listFlights(missionId, { per_page: 50 }),
            staleTime: STALE_TIME.STANDARD,
          }).catch(() => []),
          canReadMedia
            ? queryClient.fetchQuery({
                queryKey: ["mission-sensor-datasets", missionId],
                queryFn: () => mediaApi.listMissionSensorDatasets(missionId),
                staleTime: STALE_TIME.FAST,
              }).catch(() => [])
            : Promise.resolve([]),
        ]);
        const hasImportedE57 = datasets.length > 0;
        const droneIds = Array.from(new Set(flights.map((f) => f.drone_id).filter(Boolean)));
        if (!droneIds.length) {
          if (current) setHasLidarSensor(hasImportedE57);
          return;
        }
        const droneDetails = await Promise.all(
          droneIds.map((id) =>
            queryClient.fetchQuery({
              queryKey: queryKeys.drones.detail(id),
              queryFn: () => hardwareApi.getDrone(id),
              staleTime: STALE_TIME.REFERENCE,
            }).catch(() => null),
          ),
        );
        const hasDroneLidar = droneDetails.some((d) => d?.sensors.some((s) => s.sensor_type === "lidar" || s.sensor_type.toLowerCase().includes("lidar")));
        if (current) setHasLidarSensor(hasDroneLidar || hasImportedE57);
      } catch {
        if (current) setHasLidarSensor(false);
      }
    })();
    return () => { current = false; };
  }, [canReadMedia, missionId]);

  const missions = useMemo(
    () => (scope?.missions ?? []).filter((mission) => !siteId || mission.site_id === siteId),
    [scope?.missions, siteId],
  );
  const selectedMission = scope?.missions.find((mission) => mission.mission_id === missionId);

  const reloadAnalysisPayload = () => {
    if (!missionId) return;
    void invalidateAnalysisCache(missionId)
      .then(() => getAnalysisPayload(kind, analysisFilters, { canListJobs, canReadMedia }))
      .then((result) => {
        setPayload(result);
      });
  };

  useEffect(() => {
    if (!missionId) {
      setPayload(null);
      setLoading(false);
      setError("");
      return;
    }
    let current = true;
    const warm = queryClient.getQueryData<AnalysisPayload>(["analysis-payload", kind, analysisFilters, canListJobs, canReadMedia]);
    if (warm) {
      setPayload(warm);
      setLoading(false);
    } else {
      setPayload(null);
      setLoading(true);
    }
    setError("");
    void getAnalysisPayload(kind, analysisFilters, { canListJobs, canReadMedia }).then((result) => {
      if (current) setPayload(result);
    }).catch((failure: unknown) => {
      if (current) setError(failure instanceof Error ? failure.message : "Analysis could not be loaded");
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [analysisFilters, canListJobs, canReadMedia, kind, missionId]);

  const updateParams = (changes: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
    if (resetPage) next.delete("page");
    setSearchParams(next);
  };

  const selectMission = (mission: ResearcherAnalysisMission) => updateParams({
    site: mission.site_id,
    mission: mission.mission_id,
    flight: null,
    modelVersion: null,
  });

  const clearFilters = () => {
    updateParams({
      flight: null,
      modelVersion: null,
      from: null,
      to: null,
      validation: null,
      species: null,
      confidenceMin: null,
      confidenceMax: null,
    });
  };

  const hasActiveFilters = Boolean(flightId || modelVersionId || dateFrom || dateTo || validationStatus || speciesFilter || confidenceMin || confidenceMax);

  const layers = useMemo<SpatialLayer[]>(() => payload ? [
    { id: "main", label: "Site boundary", features: payload.layers.site_boundary?.features ?? [] },
    { id: "mission", label: "Mission coverage", features: payload.layers.mission_coverage?.features ?? [] },
    { id: "flight", label: "Flight routes", features: payload.layers.flight_routes?.features ?? [] },
    { id: copy.layerId, label: copy.resultLabel, features: payload.layers.results?.features ?? [] },
    { id: "validation", label: "Validation points", features: payload.layers.validation_points?.features ?? [] },
  ] : [], [copy.layerId, copy.resultLabel, payload]);

  const hasExistingResults = Boolean(
    payload && payload.records.length > 0,
  );
  const hasSpatialDatasets = Boolean(payload?.scientific_state?.spatial_datasets.length);
  const isLidarRequiredKind = kind === "canopy-height" || kind === "age-approximation";
  const isLidarBlocked = Boolean(
    isLidarRequiredKind
    && hasLidarSensor === false
    && !hasSpatialDatasets
    && !hasExistingResults
    && payload?.scientific_state?.availability_code === "no_lidar_dataset",
  );

  const basePrefix = location.pathname.startsWith("/environment/") ? "/environment" : "/research";

  return (
    <div className={`page researcher-analysis-page analysis-kind--${kind}`}>
      {/* Header */}
      <PageHeader
        eyebrow={copy.eyebrow}
        title={copy.title}
        description={copy.description}
        actions={missionId ? (
          <Link
            className="button button--outline button--sm"
            to={`${basePrefix}/missions/${missionId}/results`}
            title="Open unified geospatial mission results map"
          >
            <MapPinned size={14} style={{ marginRight: 5 }} /> View Mission Spatial Results
          </Link>
        ) : undefined}
      />

      {/* Segmented Navigation Tabs */}
      <div className="analysis-tabs an-tabs-bar" role="tablist">
        {ALL_KINDS.map((item) => {
          const currentParams = searchParams.toString();
          const targetUrl = `${basePrefix}/analysis/${item.id}${currentParams ? `?${currentParams}` : ""}`;
          const Icon = item.icon;
          return (
            <Link
              key={item.id}
              className={`analysis-tab an-tab ${kind === item.id ? "analysis-tab--active an-tab--active" : ""}`}
              to={targetUrl}
            >
              <Icon size={14} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>

      {/* Modern Vision Evidence Notice Banner */}
      {location.pathname.startsWith("/research/") && (kind === "tree-detection" || kind === "species-classification") && (
        <section className="an-evidence-banner">
          <div className="an-evidence-banner__content">
            <div className="an-evidence-icon">
              <Sparkles size={18} />
            </div>
            <div className="an-evidence-text">
              <strong className="an-evidence-title">Synchronized Mission Media &amp; Field Evidence</strong>
              <p className="an-evidence-desc">
                Tree detections and spatial counts originate from verified mobile and aerial flight media. Select or view underlying source assets in the Captured Media vault.
              </p>
            </div>
          </div>
          <div className="an-evidence-actions">
            <Link className="button button--outline button--sm" to="/research/captured-assets">
              <Video size={13} style={{ marginRight: 4 }} /> Open Captured Assets
            </Link>
          </div>
        </section>
      )}

      {isLidarBlocked && (
        <section className="notice notice--warning" style={{ margin: "16px 0" }}>
          <AlertTriangle size={20} />
          <div>
            <strong>No LiDAR dataset available for {copy.title}</strong>
            <p>Neither an attached LiDAR drone sensor nor an imported .e57 terrestrial laser scan dataset exists for this mission yet. Upload an .e57 archive on the mission workspace to compute structural height and provisional age approximations.</p>
          </div>
        </section>
      )}

      {scopeError && (
        <section className="enterprise-error">
          <div>
            <strong>Mission options could not be loaded</strong>
            <p>{scopeError}</p>
          </div>
          <Button icon={<RefreshCw size={16} />} onClick={() => loadScopes(true)} variant="outline">
            Retry
          </Button>
        </section>
      )}

      {/* Modern Scope & Filter Control Center */}
      <section className="panel analysis-filter-panel an-filter-panel" aria-label="Analysis scope and filters">
        <div className="an-filter-header">
          <div>
            <h2 className="an-filter-title">
              <SlidersHorizontal size={16} style={{ color: "var(--primary)" }} /> Scope &amp; Observation Filters
            </h2>
            <small style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>
              Filters update instant URL parameters for shareable, refreshable evidence context.
            </small>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              className="an-filter-clear-btn"
              onClick={clearFilters}
              title="Reset flight, date, classification, and confidence filters"
            >
              <RotateCcw size={12} /> Reset
            </button>
          )}
        </div>

        <div className="an-filter-grid analysis-filter-grid">
          <label className="an-field-label">
            <span><MapPin size={11} /> Survey site</span>
            <select
              aria-label="Survey site"
              className="an-field-select"
              disabled={scopeLoading}
              value={siteId}
              onChange={(event) => updateParams({ site: event.target.value, mission: null, flight: null, modelVersion: null })}
            >
              <option value="">All visible sites</option>
              {scope?.sites.map((site) => (
                <option key={site.site_id} value={site.site_id}>
                  {site.site_code} &bull; {site.site_name}
                </option>
              ))}
            </select>
          </label>

          <label className="an-field-label">
            <span><Compass size={11} /> Mission <b style={{ color: "var(--primary)" }}>*</b></span>
            <select
              aria-label="Mission"
              className="an-field-select"
              disabled={scopeLoading}
              value={missionId}
              onChange={(event) => {
                const mission = scope?.missions.find((item) => item.mission_id === event.target.value);
                updateParams({ mission: event.target.value, site: mission?.site_id ?? siteId, flight: null, modelVersion: null });
              }}
            >
              <option value="">Select mission</option>
              {missions.map((mission) => (
                <option key={mission.mission_id} value={mission.mission_id}>
                  {mission.mission_code} &bull; {mission.mission_title}
                </option>
              ))}
            </select>
          </label>

          <label className="an-field-label">
            <span><Plane size={11} /> Flight</span>
            <select
              aria-label="Flight"
              className="an-field-select"
              disabled={!selectedMission}
              value={flightId}
              onChange={(event) => updateParams({ flight: event.target.value })}
            >
              <option value="">All mission flights</option>
              {selectedMission?.flights.map((flight) => (
                <option key={flight.flight_session_id} value={flight.flight_session_id}>
                  {flight.flight_code} &bull; {flight.review_status}
                </option>
              ))}
            </select>
          </label>

          <label className="an-field-label">
            <span><Calendar size={11} /> Date from</span>
            <input
              aria-label="Date from"
              className="an-field-input"
              type="date"
              value={dateFrom}
              onChange={(event) => updateParams({ from: event.target.value })}
            />
          </label>

          <label className="an-field-label">
            <span><Calendar size={11} /> Date to</span>
            <input
              aria-label="Date to"
              className="an-field-input"
              type="date"
              value={dateTo}
              onChange={(event) => updateParams({ to: event.target.value })}
            />
          </label>

          <label className="an-field-label">
            <span><CheckCircle2 size={11} /> Validation status</span>
            <select
              aria-label="Validation status"
              className="an-field-select"
              value={validationStatus}
              onChange={(event) => updateParams({ validation: event.target.value })}
            >
              <option value="">All states</option>
              {["unvalidated", "validated", "corrected", "rejected"].map((status) => (
                <option key={status} value={status}>
                  {status.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </label>

          <label className="an-field-label">
            <span><Leaf size={11} /> Classification</span>
            <select
              aria-label="Classification"
              className="an-field-select"
              value={speciesFilter}
              onChange={(event) => updateParams({ species: event.target.value })}
            >
              <option value="">All classifications</option>
              {(payload?.available_species ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          <label className="an-field-label">
            <span><Percent size={11} /> Confidence range (%)</span>
            <div className="an-confidence-pair analysis-confidence-range">
              <input
                aria-label="Minimum confidence"
                className="an-field-input"
                max="100"
                min="0"
                placeholder="Min %"
                type="number"
                value={confidenceMin}
                onChange={(event) => updateParams({ confidenceMin: event.target.value })}
              />
              <input
                aria-label="Maximum confidence"
                className="an-field-input"
                max="100"
                min="0"
                placeholder="Max %"
                type="number"
                value={confidenceMax}
                onChange={(event) => updateParams({ confidenceMax: event.target.value })}
              />
            </div>
          </label>
        </div>
      </section>

      {/* Mission Selection Prompt */}
      {!missionId && (
        <section className="analysis-mission-selection">
          <div className="analysis-selection-copy">
            <MapPinned size={26} />
            <div>
              <span className="section-kicker">Mission selection required</span>
              <h2>Select an active mangrove survey mission</h2>
              <p>
                Spatial observations, canopy coverage maps, and detection records are grouped by mission to prevent mixing disparate sites, models, and flight sorties.
              </p>
            </div>
          </div>
          {scopeLoading ? (
            <LoadingState label="Loading available missions..." rows={3} />
          ) : (
            <div className="analysis-mission-grid">
              {missions.map((mission) => (
                <MissionCard
                  kind={kind}
                  key={mission.mission_id}
                  mission={mission}
                  onSelect={() => selectMission(mission)}
                />
              ))}
              {!missions.length && !scopeError && (
                <EmptyState
                  description="Create or join a mission, approve its flight sorties, and complete the AI detection pipeline."
                  title="No visible processed missions"
                />
              )}
            </div>
          )}
        </section>
      )}

      {/* Main Mission Analysis Dashboard */}
      {missionId && (
        <>
          {(loading || (!payload && !error && !isLidarBlocked)) && <AnalysisLoadingSkeleton />}

          {error && (
            <section className="enterprise-error">
              <div>
                <strong>Mission analysis could not be loaded</strong>
                <p>{error}</p>
              </div>
            </section>
          )}

          {payload && payload.kind === kind && !loading && !isLidarBlocked && (
            <>
              {payload.missing_reasons.length > 0 && (
                <section className="analysis-readiness-list" aria-label="Missing workflow steps">
                  {payload.missing_reasons.map((reason) => (
                    <article key={reason}>
                      <Database size={17} />
                      <span>{MISSING_COPY[reason] ?? reason.replaceAll("_", " ")}</span>
                    </article>
                  ))}
                </section>
              )}

              {isLidarRequiredKind && payload.scientific_state && (() => {
                const sci = payload.scientific_state;
                const statusInfo = AVAILABILITY_META[sci.availability_code] ?? AVAILABILITY_META.no_lidar_dataset;
                const primaryDataset = sci.spatial_datasets[0];
                return (
                  <section className="panel" style={{ marginBottom: "var(--space-4)" }} aria-label="Scientific measurement provenance and availability">
                    <div className="panel__header">
                      <div>
                        <span className="section-kicker">Scientific provenance &amp; availability</span>
                        <h2>{statusInfo.label}</h2>
                      </div>
                      <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                        <StatusBadge status={statusInfo.badge} />
                        {primaryDataset ? (
                          <Link
                            className="button button--primary button--sm"
                            to={`${basePrefix}/spatial-datasets/${primaryDataset.sensor_dataset_id}`}
                          >
                            Open E57 Spatial Viewer
                          </Link>
                        ) : null}
                      </div>
                    </div>
                    <div style={{ display: "grid", gap: "12px", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", fontSize: "13px", lineHeight: 1.5 }}>
                      <div>
                        <strong style={{ display: "block", marginBottom: "4px" }}>Source Acquisition</strong>
                        <p style={{ margin: 0, color: "var(--text-muted)" }}>
                          {primaryDataset
                            ? `Imported E57 Terrestrial Scan (${primaryDataset.file_name}) · Profile: ${primaryDataset.processing_profile ?? "generic"}`
                            : hasLidarSensor
                              ? "Drone-mounted LiDAR sensor payload"
                              : "No E57 or drone LiDAR dataset attached"}
                        </p>
                      </div>
                      {kind === "canopy-height" ? (
                        <div>
                          <strong style={{ display: "block", marginBottom: "4px" }}>Individual Tree Height vs. Canopy Surface</strong>
                          <p style={{ margin: 0, color: "var(--text-muted)" }}>
                            {sci.measured_height_trees} of {sci.total_segmented_trees} segmented stems have E57 full-resolution structural height bounds. These are individual tree heights (not an interpolated aerial Canopy Height Model surface).
                          </p>
                        </div>
                      ) : (
                        <div>
                          <strong style={{ display: "block", marginBottom: "4px" }}>Growth Model &amp; Limitations</strong>
                          <p style={{ margin: 0, color: "var(--text-muted)" }}>
                            {sci.growth_models.length
                              ? sci.growth_models.map((m) => `${m.model_name}: ${m.formula_expression} — ${m.source_reference}`).join(" | ")
                              : "No species growth model registered in database."}
                            {" "}Provisional species assignments remain unverified ({sci.provisional_species_trees} provisional, {sci.unidentified_species_trees} unidentified requiring species ID).
                          </p>
                        </div>
                      )}
                    </div>
                  </section>
                );
              })()}

              {/* Executive Survey Context Strip (6 Articles) */}
              <section className="analysis-context-strip an-context-strip">
                <article className="an-context-card">
                  <div className="an-context-card__top">
                    <span className="an-context-card__label"><MapPin size={11} /> Site</span>
                    <span style={{ fontSize: "0.6875rem", fontWeight: 700, color: "var(--text-muted)" }}>{payload.context.site_code}</span>
                  </div>
                  <strong className="an-context-card__val" title={payload.context.site_name}>
                    {payload.context.site_name}
                  </strong>
                  <small className="an-context-card__sub">Survey Location</small>
                </article>

                <article className="an-context-card">
                  <div className="an-context-card__top">
                    <span className="an-context-card__label"><Compass size={11} /> Mission</span>
                    <StatusBadge status={payload.context.mission_status} />
                  </div>
                  <strong className="an-context-card__val">
                    {payload.context.mission_code}
                  </strong>
                  <small className="an-context-card__sub">Identifier Code</small>
                </article>

                <article className="an-context-card">
                  <div className="an-context-card__top">
                    <span className="an-context-card__label"><Plane size={11} /> Flights</span>
                    <span style={{ fontSize: "0.6875rem", fontWeight: 700, color: "var(--primary)" }}>Approved</span>
                  </div>
                  <strong className="an-context-card__val">
                    {payload.context.approved_flights} / {payload.context.flight_count}
                  </strong>
                  <small className="an-context-card__sub">Flight Sorties</small>
                </article>

                <article className="an-context-card">
                  <div className="an-context-card__top">
                    <span className="an-context-card__label"><Ruler size={11} /> Coverage</span>
                    <span style={{ fontSize: "0.6875rem", color: "var(--text-muted)" }}>Completed</span>
                  </div>
                  <strong className="an-context-card__val">
                    {payload.context.coverage_completed_ha ?? 0} ha
                  </strong>
                  <small className="an-context-card__sub">{payload.context.coverage_target_ha ?? 0} ha target</small>
                </article>

                <article className="an-context-card">
                  <div className="an-context-card__top">
                    <span className="an-context-card__label"><Cpu size={11} /> Processing</span>
                    <span style={{ fontSize: "0.6875rem", fontWeight: 700, color: payload.context.processing_complete ? "#10b981" : "var(--gold)" }}>
                      {payload.context.processing_complete ? "Complete" : "Pending"}
                    </span>
                  </div>
                  <strong className="an-context-card__val">
                    {payload.context.processing_complete ? "Verified" : "In Progress"}
                  </strong>
                  <small className="an-context-card__sub">{new Date(payload.context.survey_date).toLocaleDateString()}</small>
                </article>

                <article className="an-context-card">
                  <div className="an-context-card__top">
                    <span className="an-context-card__label"><CheckCircle2 size={11} /> Validation</span>
                    <span style={{ fontSize: "0.6875rem", fontWeight: 700, color: "var(--text-muted)" }}>Ground Truth</span>
                  </div>
                  <strong className="an-context-card__val">
                    {payload.context.validation_progress.validated} / {payload.context.validation_progress.total}
                  </strong>
                  <small className="an-context-card__sub">Reviewed Records</small>
                </article>
              </section>

              {/* Modern KPI Summary Grid */}
              <section className="analysis-summary-grid an-summary-grid">
                <article className="enterprise-metric-card an-kpi-card an-kpi-card--emerald">
                  <div className="an-kpi-label">
                    <span>Total Detected Trees</span>
                    <TreePine size={14} style={{ color: "#10b981" }} />
                  </div>
                  <strong className="an-kpi-val an-kpi-val--emerald">
                    {payload.summary.total.toLocaleString()}
                  </strong>
                  <p className="an-kpi-sub">Georeferenced tree crowns</p>
                </article>

                <article className="enterprise-metric-card an-kpi-card an-kpi-card--blue">
                  <div className="an-kpi-label">
                    <span>Validated &bull; Final</span>
                    <CheckCircle2 size={14} style={{ color: "#3b82f6" }} />
                  </div>
                  <strong className="an-kpi-val an-kpi-val--blue">
                    {payload.summary.validated.toLocaleString()}
                  </strong>
                  <p className="an-kpi-sub">Field verified observations</p>
                </article>

                <article className="enterprise-metric-card an-kpi-card an-kpi-card--emerald">
                  <div className="an-kpi-label">
                    <span>High Confidence</span>
                    <Sparkles size={14} style={{ color: "#10b981" }} />
                  </div>
                  <strong className="an-kpi-val an-kpi-val--emerald">
                    {payload.summary.high_confidence.toLocaleString()}
                  </strong>
                  <p className="an-kpi-sub">At least 85% model confidence</p>
                </article>

                <article className="enterprise-metric-card an-kpi-card an-kpi-card--amber">
                  <div className="an-kpi-label">
                    <span>Low Confidence</span>
                    <AlertTriangle size={14} style={{ color: "#f59e0b" }} />
                  </div>
                  <strong className="an-kpi-val an-kpi-val--amber">
                    {payload.summary.low_confidence.toLocaleString()}
                  </strong>
                  <p className="an-kpi-sub">
                    Below {Math.round((payload.context.conf_threshold ?? 0.65) * 100)}% &bull; flagged for review
                  </p>
                </article>

                {kind !== "tree-detection" && kind !== "species-classification" && (
                  <article className="enterprise-metric-card an-kpi-card an-kpi-card--purple">
                    <div className="an-kpi-label">
                      <span>{kind === "canopy-height" ? "Mean Height" : "Mean Approximate Age"}</span>
                      <Ruler size={14} style={{ color: "#8b5cf6" }} />
                    </div>
                    <strong className="an-kpi-val">
                      {fixed(payload.summary.average, kind === "canopy-height" ? " m" : " yr")}
                    </strong>
                    <p className="an-kpi-sub">Median: {fixed(payload.summary.median)}</p>
                  </article>
                )}
              </section>

              {/* Spatial Evidence Map Studio Card */}
              <section className="panel analysis-map-panel an-map-card">
                <div className="panel__header an-map-header">
                  <div>
                    <h2 className="an-map-title">
                      <MapPinned size={18} style={{ color: "var(--primary)" }} /> {copy.resultLabel} Spatial Distribution
                    </h2>
                    <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                      Interactive GIS layer showing tree crown centroids, survey boundary, and flight corridors.
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                    <span className="an-map-badge" data-kind={payload.kind} data-testid="analysis-mapped-count">
                      {payload.layers.results.features.length.toLocaleString()} mapped results
                    </span>
                    <Link
                      to={`${basePrefix}/missions/${missionId}/results`}
                      className="button button--ghost button--sm"
                      title="Open full-screen mission spatial results map"
                    >
                      <ExternalLink size={13} style={{ marginRight: 4 }} /> Fullscreen Map
                    </Link>
                  </div>
                </div>

                <SpatialWorkspaceMap
                  emptyMessage={
                    hasActiveFilters
                      ? "No records match the selected filters."
                      : payload.layers.results.features.length === 0 && payload.scientific_state?.spatial_datasets.length
                        ? "Terrestrial E57 tree segments are measured in local scanner coordinates rather than WGS84; open the 3D Spatial Dataset Viewer to inspect individual trees."
                        : undefined
                  }
                  height={560}
                  isFiltered={hasActiveFilters}
                  layers={layers}
                  onFeatureClick={(feature) => {
                    const id = feature.properties?.tree_observation_id;
                    if (id) navigate(`/results/trees/${id}?tab=${resultTab[kind]}`);
                  }}
                  onResetFilters={hasActiveFilters ? clearFilters : undefined}
                />
                {payload.layers.results.features.length === 0 && payload.scientific_state?.spatial_datasets[0] ? (
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", padding: "12px 16px", borderTop: "1px solid var(--border)", background: "var(--surface-raised)", fontSize: "13px" }}>
                    <span style={{ color: "var(--text-muted)" }}>
                      Terrestrial E57 scans ({payload.scientific_state.spatial_datasets[0].file_name}) preserve metric ENU tree coordinates rather than guessed GPS coordinates.
                    </span>
                    <Link
                      className="button button--outline button--sm"
                      to={`${basePrefix}/spatial-datasets/${payload.scientific_state.spatial_datasets[0].sensor_dataset_id}`}
                    >
                      Inspect in 3D Spatial Viewer
                    </Link>
                  </div>
                ) : null}
              </section>

              {/* Analysis Charts Grid */}
              <AnalysisCharts kind={kind} payload={payload} />

              {/* Detailed Result Provenance Table */}
              <section className="panel table-panel analysis-records an-records-card">
                <div className="table-meta an-records-header">
                  <div>
                    <h2 style={{ fontSize: "1.0625rem", fontWeight: 700, margin: 0, display: "flex", alignItems: "center", gap: "6px" }}>
                      <Layers size={17} style={{ color: "var(--primary)" }} /> Detailed Observation Archive
                    </h2>
                    <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                      Individual tree crown detections, confidence distributions, and model execution links.
                    </span>
                  </div>
                  <span className="an-map-badge">
                    {payload.total_count.toLocaleString()} filtered records
                  </span>
                </div>

                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Tree Code / Label</th>
                        <th>Mission / Flight</th>
                        <th>Confidence</th>
                        <th>Model Provenance</th>
                        <th>Source Media &amp; Video Part</th>
                        <th>Bounding Box &amp; Photo</th>
                        <th>Validation</th>
                        <th style={{ textAlign: "right" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payload.records.map((record) => {
                        const confVal = record.confidence != null ? record.confidence * 100 : null;
                        const confClass = confVal != null && confVal >= 85
                          ? "an-confidence-pill--high"
                          : confVal != null && confVal >= 65
                            ? "an-confidence-pill--medium"
                            : "an-confidence-pill--low";
                        const boxMeta = parseBoundingBoxMeta(record.bounding_box);
                        const videoPartLabel = formatVideoSegmentLabel(boxMeta, record.source_file_type);
                        const bboxText = formatBboxCoords(boxMeta);
                        const isFromInference = Boolean(
                          record.model_run_id
                          || record.processing_job_id
                          || record.ai_category
                          || kind === "species-classification",
                        );

                        return (
                          <tr
                            key={record.result_id}
                            data-clickable="true"
                            onClick={() => navigate(`/results/trees/${record.tree_observation_id}?tab=${resultTab[kind]}`)}
                          >
                            <td>
                              <div className="flex min-w-0 max-w-[240px] flex-col gap-1">
                                <span className="an-tree-pill min-w-0 flex-wrap">
                                  <TreePine size={13} style={{ color: "var(--primary)", flexShrink: 0 }} />
                                  <span className="truncate">{record.tree_code}</span>
                                  <CopyButton text={record.tree_code} label="Copy tree code" />
                                </span>
                                <small className="table-subtext break-words" title={record.result_label}>
                                  {kind === "species-classification" ? (
                                    <em className="scientific-name">{record.result_label}</em>
                                  ) : (
                                    record.result_label
                                  )}
                                </small>
                              </div>
                            </td>
                            <td>
                              <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                                <span style={{ fontWeight: 600 }}>{record.mission_code}</span>
                                <small className="table-subtext">
                                  {record.flight_code ?? "Mission-level result"}
                                </small>
                              </div>
                            </td>
                            <td>
                              <div className="flex flex-col gap-0.5">
                                <span className={`an-confidence-pill ${confClass}`}>
                                  {pct(record.confidence)}
                                </span>
                                {record.ai_category ? (
                                  <small className="table-subtext" title="Original AI output">
                                    AI: {record.ai_category} ({pct(record.ai_confidence ?? record.confidence)})
                                  </small>
                                ) : null}
                              </div>
                            </td>
                            <td>
                              <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                                <span style={{ fontWeight: 600 }}>{record.model_name ?? "YOLO26-Seg"}</span>
                                <small className="table-subtext" style={{ fontFamily: "var(--font-mono)" }}>
                                  {record.version_label ?? "yolo26_mangrove_seg"} {record.processing_job_id ? `• ${record.processing_job_id.slice(0, 8)}` : ""}
                                </small>
                              </div>
                            </td>
                            <td>
                              <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                                <span style={{ fontWeight: 500 }} title={record.source_file_name ?? ""}>
                                  {record.source_file_name ? (
                                    <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                                      <Video size={12} style={{ color: "var(--primary)" }} />
                                      {record.source_file_name.length > 24 ? `${record.source_file_name.slice(0, 22)}…` : record.source_file_name}
                                    </span>
                                  ) : record.source_dataset_id ? (
                                    record.source_dataset_id
                                  ) : (
                                    "Aerial Sensor"
                                  )}
                                </span>
                                <small className="table-subtext" title={videoPartLabel}>
                                  {videoPartLabel}
                                </small>
                              </div>
                            </td>
                            <td onClick={(e) => e.stopPropagation()}>
                              <div className="flex flex-col items-start gap-1.5">
                                {boxMeta.x1 != null ? (
                                  <span className="table-subtext" style={{ fontFamily: "var(--font-mono)", fontSize: "11px" }}>
                                    {bboxText}
                                  </span>
                                ) : (
                                  <span className="status-badge status-badge--watch" title="Re-run detection on the source asset to record coordinates">
                                    Missing bbox
                                  </span>
                                )}
                                <button
                                  className="button button--outline button--sm"
                                  onClick={() => setInspectedRecord(record)}
                                  style={{ padding: "2px 8px", fontSize: "11px", minHeight: "26px" }}
                                  type="button"
                                >
                                  <Scan size={12} style={{ marginRight: 4 }} />
                                  {boxMeta.x1 == null
                                    ? "Inspect / Re-run"
                                    : boxMeta.segmentationPolygon.length >= 3
                                      ? "View photo & mask"
                                      : "View photo / frame"}
                                </button>
                              </div>
                            </td>
                            <td>
                              <div className="flex flex-col items-start gap-1">
                                <div className="flex flex-wrap items-center gap-1">
                                  {isFromInference ? (
                                    <span className="status-badge status-badge--ai" title="Generated from AI model inference">
                                      AI generated
                                    </span>
                                  ) : null}
                                  <StatusBadge status={record.validation_status} />
                                </div>
                                {record.verified_by_name ? (
                                  <small className="table-subtext">
                                    Verified by {record.verified_by_name}
                                    {record.verified_at ? ` · ${new Date(record.verified_at).toLocaleDateString()}` : ""}
                                  </small>
                                ) : null}
                                {record.rejection_reason ? (
                                  <small className="table-subtext" style={{ color: "#dc2626" }}>
                                    Reason: {record.rejection_reason}
                                  </small>
                                ) : null}
                              </div>
                            </td>
                            <td style={{ textAlign: "right" }} onClick={(e) => e.stopPropagation()}>
                              <RowActionsMenu
                                label={`Actions for ${record.tree_code}`}
                                actions={[
                                  {
                                    href: `/results/trees/${record.tree_observation_id}?tab=${resultTab[kind]}`,
                                    icon: Eye,
                                    label: "Inspect result",
                                  },
                                  ...(record.source_dataset_id ? [{
                                    href: `${basePrefix}/spatial-datasets/${record.source_dataset_id}`,
                                    icon: Box,
                                    label: "Open in 3D Spatial Viewer",
                                  }] : []),
                                ]}
                              />
                            </td>
                          </tr>
                        );
                      })}
                      {!payload.records.length && (
                        <tr>
                          <td colSpan={8}>
                            <div className="table-empty">
                              <strong>No records match the selected filters.</strong>
                              <span>Try broadening the flight, date range, classification, validation status, or confidence bounds.</span>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {inspectedRecord && (
                  <div
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
                    onClick={() => setInspectedRecord(null)}
                    role="dialog"
                  >
                    <div
                      className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl p-4 shadow-2xl sm:p-5"
                      onClick={(event) => event.stopPropagation()}
                      style={{
                        backgroundColor: "var(--surface)",
                        border: "1px solid var(--border)",
                        color: "var(--text)",
                      }}
                    >
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="section-kicker">Detection Evidence</span>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h3 className="m-0 truncate text-base font-semibold" style={{ color: "var(--text)" }}>
                              {inspectedRecord.tree_code} · {inspectedRecord.mission_code}
                            </h3>
                            {(inspectedRecord.model_run_id || inspectedRecord.processing_job_id || inspectedRecord.ai_category || kind === "species-classification") ? (
                              <span className="status-badge status-badge--ai">AI generated</span>
                            ) : null}
                            <StatusBadge status={inspectedRecord.validation_status} />
                          </div>
                        </div>
                        <button
                          aria-label="Close detection visual preview"
                          className="rounded-lg border p-1.5"
                          onClick={() => setInspectedRecord(null)}
                          style={{
                            borderColor: "var(--border)",
                            color: "var(--text-muted)",
                            backgroundColor: "var(--surface-muted)",
                          }}
                          type="button"
                        >
                          <X size={16} />
                        </button>
                      </div>
                      <DetectionVisualInspector
                        aiCategory={inspectedRecord.ai_category}
                        aiConfidence={inspectedRecord.ai_confidence}
                        boundingBox={inspectedRecord.bounding_box}
                        confidence={inspectedRecord.confidence}
                        crownPolygon={inspectedRecord.crown_polygon}
                        flightSessionId={inspectedRecord.flight_session_id}
                        missionId={inspectedRecord.mission_id}
                        onReprocessed={reloadAnalysisPayload}
                        rejectionReason={inspectedRecord.rejection_reason}
                        sourceFileName={inspectedRecord.source_file_name}
                        sourceFileType={inspectedRecord.source_file_type}
                        sourceMediaId={inspectedRecord.source_media_id}
                        speciesLabel={inspectedRecord.species_name ?? inspectedRecord.result_label}
                        treeCode={inspectedRecord.tree_code}
                        validationStatus={inspectedRecord.validation_status}
                        verifiedAt={inspectedRecord.verified_at}
                        verifiedByName={inspectedRecord.verified_by_name}
                      />
                    </div>
                  </div>
                )}

                <TablePagination
                  page={payload.page}
                  pageSize={payload.page_size}
                  total={payload.total_count}
                  onPageChange={(nextPage) => updateParams({ page: String(nextPage) }, false)}
                  onPageSizeChange={(nextSize) => updateParams({ pageSize: String(nextSize), page: null }, false)}
                />
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
