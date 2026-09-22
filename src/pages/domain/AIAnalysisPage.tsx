import { AlertTriangle, ArrowRight, Database, Eye, LoaderCircle, MapPinned, RefreshCw } from "lucide-react";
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
import { SpatialWorkspaceMap, type SpatialLayer } from "../../components/maps/SpatialWorkspaceMap";
import { hardwareApi } from "../../api/hardware";
import { operationsApi } from "../../api/operations";
import {
  getAnalysisPayload,
  getResearcherAnalysisScopes,
  type AnalysisKind,
  type AnalysisPayload,
  type ResearcherAnalysisMission,
  type ResearcherAnalysisScope,
} from "../../services/analyticsService";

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
const pct = (value: number | null) => value == null ? "—" : `${(value * 100).toFixed(1)}%`;
const fixed = (value: number | null, unit = "") => value == null ? "N/A" : `${value.toFixed(2)}${unit}`;

const ALL_KINDS: Array<{ id: AnalysisKind; label: string; requiresLidar?: boolean }> = [
  { id: "tree-detection", label: "Tree Detection & Counting" },
  { id: "species-classification", label: "Species Classification" },
  { id: "canopy-height", label: "Canopy Height Estimation", requiresLidar: true },
  { id: "age-approximation", label: "Age Approximation", requiresLidar: true },
];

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
  return <article className="panel analysis-mission-card">
    <header><span>{mission.site_name}</span><StatusBadge status={mission.mission_status}/></header>
    <h3>{mission.mission_title}</h3>
    <p>{mission.mission_code} · {new Date(mission.planned_start).toLocaleDateString()}</p>
    <dl>
      <div><dt>Available results</dt><dd>{count.toLocaleString()}</dd></div>
      <div><dt>Flights</dt><dd>{mission.flights.length}</dd></div>
      <div><dt>Coverage</dt><dd>{mission.coverage_completed_ha ?? 0} ha</dd></div>
    </dl>
    <Button disabled={!count} onClick={onSelect} variant={count ? "primary" : "outline"}>
      {count ? "Select mission" : "Results not ready"} <ArrowRight size={15}/>
    </Button>
  </article>;
}

export function AIAnalysisPage() {
  const location = useLocation();
  const segment = location.pathname.split("/").at(-1) as AnalysisKind;
  const kind: AnalysisKind = segment in COPY ? segment : "tree-detection";
  const copy = COPY[kind];
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [scope, setScope] = useState<ResearcherAnalysisScope | null>(null);
  const [scopeError, setScopeError] = useState("");
  const [scopeLoading, setScopeLoading] = useState(true);
  const [payload, setPayload] = useState<AnalysisPayload | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [hasLidarSensor, setHasLidarSensor] = useState<boolean | null>(null);

  const siteId = searchParams.get("site") ?? "";
  const missionId = searchParams.get("mission") ?? "";
  const flightId = searchParams.get("flight") ?? "";
  const modelVersionId = searchParams.get("modelVersion") ?? "";
  const dateFrom = searchParams.get("from") ?? "";
  const dateTo = searchParams.get("to") ?? "";
  const validationStatus = searchParams.get("validation") ?? "";
  const confidenceMin = searchParams.get("confidenceMin") ?? "";
  const confidenceMax = searchParams.get("confidenceMax") ?? "";
  const page = asNumber(searchParams.get("page"), 1);
  const pageSize = asNumber(searchParams.get("pageSize"), 25);

  const loadScopes = () => {
    setScopeLoading(true);
    setScopeError("");
    void getResearcherAnalysisScopes()
      .then(setScope)
      .catch((failure: unknown) => setScopeError(failure instanceof Error ? failure.message : "Analysis scopes unavailable"))
      .finally(() => setScopeLoading(false));
  };
  useEffect(loadScopes, []);

  // Dynamically check attached hardware for LiDAR sensors
  useEffect(() => {
    if (!missionId) {
      setHasLidarSensor(null);
      return;
    }
    let current = true;
    void (async () => {
      try {
        const flights = await operationsApi.listFlights(missionId, { per_page: 50 });
        const droneIds = Array.from(new Set(flights.map((f) => f.drone_id).filter(Boolean)));
        if (!droneIds.length) {
          if (current) setHasLidarSensor(false);
          return;
        }
        const droneDetails = await Promise.all(droneIds.map((id) => hardwareApi.getDrone(id).catch(() => null)));
        const hasLidar = droneDetails.some((d) => d?.sensors.some((s) => s.sensor_type === "lidar" || s.sensor_type.toLowerCase().includes("lidar")));
        if (current) setHasLidarSensor(hasLidar);
      } catch {
        if (current) setHasLidarSensor(false);
      }
    })();
    return () => { current = false; };
  }, [missionId]);

  const missions = useMemo(
    () => (scope?.missions ?? []).filter((mission) => !siteId || mission.site_id === siteId),
    [scope?.missions, siteId],
  );
  const selectedMission = scope?.missions.find((mission) => mission.mission_id === missionId);
  useEffect(() => {
    if (!missionId) {
      setPayload(null);
      setError("");
      return;
    }
    let current = true;
    setLoading(true);
    setError("");
    void getAnalysisPayload(kind, {
      missionId,
      flightId: flightId || undefined,
      modelVersionId: modelVersionId || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      validationStatus: validationStatus || undefined,
      confidenceMin: confidenceMin ? Number(confidenceMin) / 100 : undefined,
      confidenceMax: confidenceMax ? Number(confidenceMax) / 100 : undefined,
      page,
      pageSize,
    }).then((result) => {
      if (current) setPayload(result);
    }).catch((failure: unknown) => {
      if (current) setError(failure instanceof Error ? failure.message : "Analysis could not be loaded");
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [confidenceMax, confidenceMin, dateFrom, dateTo, flightId, kind, missionId, modelVersionId, page, pageSize, validationStatus]);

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

  const layers = useMemo<SpatialLayer[]>(() => payload ? [
    { id: "main", label: "Site boundary", features: payload.layers.site_boundary?.features ?? [] },
    { id: "mission", label: "Mission coverage", features: payload.layers.mission_coverage?.features ?? [] },
    { id: "flight", label: "Flight routes", features: payload.layers.flight_routes?.features ?? [] },
    { id: copy.layerId, label: copy.resultLabel, features: payload.layers.results?.features ?? [] },
    { id: "validation", label: "Validation points", features: payload.layers.validation_points?.features ?? [] },
  ] : [], [copy.layerId, copy.resultLabel, payload]);

  const isLidarRequiredKind = kind === "canopy-height" || kind === "age-approximation";
  const isLidarBlocked = isLidarRequiredKind && hasLidarSensor === false;

  return <div className={`page researcher-analysis-page analysis-kind--${kind}`}>
    <PageHeader eyebrow={copy.eyebrow} title={copy.title} description={copy.description}/>

    <div className="analysis-tabs" role="tablist">
      {ALL_KINDS.map((item) => {
        const itemBlocked = item.requiresLidar && hasLidarSensor === false;
        const currentParams = searchParams.toString();
        const targetUrl = `/research/analysis/${item.id}${currentParams ? `?${currentParams}` : ""}`;
        return itemBlocked ? (
          <button
            key={item.id}
            className="analysis-tab analysis-tab--disabled"
            disabled
            title="LiDAR sensor required on attached drone"
            type="button"
          >
            <span>{item.label}</span>
            <small className="badge--warning">No LiDAR</small>
          </button>
        ) : (
          <Link
            key={item.id}
            className={`analysis-tab ${kind === item.id ? "analysis-tab--active" : ""}`}
            to={targetUrl}
          >
            <span>{item.label}</span>
          </Link>
        );
      })}
    </div>

    {location.pathname.startsWith("/research/") && (kind === "tree-detection" || kind === "species-classification") && <section className="notice">
      <Database size={18}/>
      <div><strong>New processing starts from synchronized field media</strong><p>Open Captured Assets to select a private mobile upload, inspect its mission context, and create a durable processing job.</p></div>
      <Link className="button button--outline button--sm" to="/research/captured-assets">Open Captured Assets</Link>
    </section>}

    {isLidarBlocked && <section className="notice notice--warning" style={{ margin: "16px 0" }}>
      <AlertTriangle size={20} />
      <div>
        <strong>LiDAR Sensor Required for {copy.title}</strong>
        <p>No LiDAR sensor is attached to the drone associated with this mission. Canopy Height Estimation and Age Approximation are disabled without LiDAR depth point clouds.</p>
      </div>
    </section>}

    {scopeError && <section className="enterprise-error"><div><strong>Mission options could not be loaded</strong><p>{scopeError}</p></div><Button icon={<RefreshCw size={16}/>} onClick={loadScopes} variant="outline">Retry</Button></section>}

    <section className="panel analysis-filter-panel" aria-label="Analysis scope and filters">
      <div className="analysis-filter-heading"><div><span className="section-kicker"></span><h2>Scope & Filters</h2></div><small>Filters are preserved in the URL for refreshable, shareable analysis context.</small></div>
      <div className="analysis-filter-grid">
        <label><span>Survey site</span><select aria-label="Survey site" disabled={scopeLoading} value={siteId} onChange={(event) => updateParams({ site: event.target.value, mission: null, flight: null, modelVersion: null })}><option value="">All visible sites</option>{scope?.sites.map((site) => <option key={site.site_id} value={site.site_id}>{site.site_code} · {site.site_name}</option>)}</select></label>
        <label><span>Mission <b>*</b></span><select aria-label="Mission" disabled={scopeLoading} value={missionId} onChange={(event) => {
          const mission = scope?.missions.find((item) => item.mission_id === event.target.value);
          updateParams({ mission: event.target.value, site: mission?.site_id ?? siteId, flight: null, modelVersion: null });
        }}><option value="">Select mission</option>{missions.map((mission) => <option key={mission.mission_id} value={mission.mission_id}>{mission.mission_code} · {mission.mission_title}</option>)}</select></label>
        <label><span>Flight</span><select aria-label="Flight" disabled={!selectedMission} value={flightId} onChange={(event) => updateParams({ flight: event.target.value })}><option value="">All mission flights</option>{selectedMission?.flights.map((flight) => <option key={flight.flight_session_id} value={flight.flight_session_id}>{flight.flight_code} · {flight.review_status}</option>)}</select></label>
        <label><span>Date from</span><input aria-label="Date from" type="date" value={dateFrom} onChange={(event) => updateParams({ from: event.target.value })}/></label>
        <label><span>Date to</span><input aria-label="Date to" type="date" value={dateTo} onChange={(event) => updateParams({ to: event.target.value })}/></label>
        <label><span>Validation status</span><select aria-label="Validation status" value={validationStatus} onChange={(event) => updateParams({ validation: event.target.value })}><option value="">All states</option>{["unvalidated","validated","corrected","rejected"].map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}</select></label>
        <label><span>Confidence range (%)</span><div className="analysis-confidence-range"><input aria-label="Minimum confidence" max="100" min="0" placeholder="Min" type="number" value={confidenceMin} onChange={(event) => updateParams({ confidenceMin: event.target.value })}/><input aria-label="Maximum confidence" max="100" min="0" placeholder="Max" type="number" value={confidenceMax} onChange={(event) => updateParams({ confidenceMax: event.target.value })}/></div></label>
      </div>
    </section>

    {!missionId && <section className="analysis-mission-selection">
      <div className="analysis-selection-copy"><MapPinned size={24}/><div><span className="section-kicker">Mission required</span><h2>Select a processed mission</h2><p>Results stay hidden until a mission is selected, preventing unrelated sites, flights, and model runs from being mixed together.</p></div></div>
      {scopeLoading ? <LoadingState label="Loading visible missions" rows={3}/> : <div className="analysis-mission-grid">{missions.map((mission) => <MissionCard kind={kind} key={mission.mission_id} mission={mission} onSelect={() => selectMission(mission)}/>)}{!missions.length && !scopeError && <EmptyState description="Create or join a mission, approve its flights, and complete the required processing pipeline." title="No visible processed missions"/>}</div>}
    </section>}

    {missionId && <>
      {(loading || (scopeLoading && missionId)) && <AnalysisLoadingSkeleton />}
      {error && <section className="enterprise-error"><div><strong>Mission analysis could not be loaded</strong><p>{error}</p></div></section>}
      {payload && !loading && !scopeLoading && !isLidarBlocked && <>
        {payload.missing_reasons.length > 0 && <section className="analysis-readiness-list" aria-label="Missing workflow steps">{payload.missing_reasons.map((reason) => <article key={reason}><Database size={17}/><span>{MISSING_COPY[reason] ?? reason.replaceAll("_", " ")}</span></article>)}</section>}

        <section className="analysis-context-strip">
          <article><span>Site</span><strong>{payload.context.site_name}</strong><small>{payload.context.site_code}</small></article>
          <article><span>Mission</span><strong>{payload.context.mission_code}</strong><small>{payload.context.mission_status}</small></article>
          <article><span>Flights</span><strong>{payload.context.approved_flights}/{payload.context.flight_count}</strong><small>approved / total</small></article>
          <article><span>Coverage</span><strong>{payload.context.coverage_completed_ha ?? 0} ha</strong><small>{payload.context.coverage_target_ha ?? 0} ha target</small></article>
          <article><span>Processing</span><strong>{payload.context.processing_complete ? "Complete" : "Pending"}</strong><small>{new Date(payload.context.survey_date).toLocaleDateString()}</small></article>
          <article><span>Validation</span><strong>{payload.context.validation_progress.validated}/{payload.context.validation_progress.total}</strong><small>reviewed records</small></article>
        </section>

        <section className="analysis-summary-grid">
          <article className="enterprise-metric-card"><span>Total results</span><strong>{payload.summary.total.toLocaleString()}</strong><p>Current mission and filters</p></article>
          <article className="enterprise-metric-card"><span>Validated/final</span><strong>{payload.summary.validated.toLocaleString()}</strong><p>Reviewed scientific evidence</p></article>
          <article className="enterprise-metric-card"><span>High confidence</span><strong>{payload.summary.high_confidence.toLocaleString()}</strong><p>At least 85%</p></article>
          <article className="enterprise-metric-card"><span>Low confidence</span><strong>{payload.summary.low_confidence.toLocaleString()}</strong><p>Below 65%</p></article>
          {kind !== "tree-detection" && kind !== "species-classification" && <article className="enterprise-metric-card"><span>{kind === "canopy-height" ? "Mean height" : "Mean approximate age"}</span><strong>{fixed(payload.summary.average, kind === "canopy-height" ? " m" : " yr")}</strong><p>Median {fixed(payload.summary.median)}</p></article>}
        </section>

        <section className="panel analysis-map-panel">
          <div className="panel__header"><div><span className="section-kicker">Mission map</span><h2>{copy.resultLabel} spatial evidence</h2></div><span>{payload.layers.results.features.length.toLocaleString()} mapped results</span></div>
          <SpatialWorkspaceMap height={570} layers={layers} onFeatureClick={(feature) => {
            const id = feature.properties?.tree_observation_id;
            if (id) navigate(`/results/trees/${id}?tab=${resultTab[kind]}`);
          }}/>
        </section>

        <AnalysisCharts kind={kind} payload={payload}/>

        <section className="panel table-panel analysis-records">
          <div className="table-meta"><div><span className="section-kicker">Secondary archive</span><h2>Detailed result provenance</h2></div><span>{payload.total_count.toLocaleString()} filtered records</span></div>
          <div className="table-scroll"><table><thead><tr><th>Tree / result</th><th>Mission / flight</th><th>Confidence</th><th>Model provenance</th><th>Source data</th><th>Validation</th><th>Actions</th></tr></thead><tbody>
            {payload.records.map((record) => <tr key={record.result_id} data-clickable="true" onClick={() => navigate(`/results/trees/${record.tree_observation_id}?tab=${resultTab[kind]}`)}>
              <td><strong>{record.tree_code}</strong><small className="table-subtext">{kind === "species-classification" ? <em className="scientific-name">{record.result_label}</em> : record.result_label}</small></td>
              <td>{record.mission_code}<small className="table-subtext">{record.flight_code ?? "Mission-level result"}</small></td>
              <td>{pct(record.confidence)}</td>
              <td>{record.model_name ?? "Model unavailable"}<small className="table-subtext">{record.version_label ?? "Version unavailable"} · {record.processing_job_id ?? "No job"}</small></td>
              <td>{record.source_file_name ?? record.source_dataset_id ?? "Source unavailable"}<small className="table-subtext">{record.model_run_id ?? "No model run"}</small></td>
              <td><StatusBadge status={record.validation_status}/></td>
              <td onClick={(e) => e.stopPropagation()}><RowActionsMenu label={`Actions for ${record.tree_code}`} actions={[{ href: `/results/trees/${record.tree_observation_id}?tab=${resultTab[kind]}`, icon: Eye, label: "Inspect result" }]}/></td>
            </tr>)}
            {!payload.records.length && <tr><td colSpan={7}><div className="table-empty"><strong>No records match these filters</strong><span>Broaden the flight, model, date, validation, or confidence selection.</span></div></td></tr>}
          </tbody></table></div>
          <TablePagination page={payload.page} pageSize={payload.page_size} total={payload.total_count} onPageChange={(nextPage) => updateParams({ page: String(nextPage) }, false)} onPageSizeChange={(nextSize) => updateParams({ pageSize: String(nextSize), page: null }, false)}/>
        </section>
      </>}
    </>}
  </div>;
}
