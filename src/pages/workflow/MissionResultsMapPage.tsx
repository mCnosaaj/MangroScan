import { Calendar, Compass, Hourglass, Layers3, Leaf, RotateCcw, Ruler, ShieldCheck, TreePine, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { operationsApi, type MissionResource } from "../../api/operations";
import { resultsApi, type LayerResource, type TreeObservationResource } from "../../api/results";
import { validationApi } from "../../api/validation";
import { AppCheckbox } from "../../components/common/AppForm";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { PageHeader } from "../../components/common/PageHeader";
import { SpatialWorkspaceMap, type SpatialLayer } from "../../components/maps/SpatialWorkspaceMap";
import { useAuth } from "../../context/AuthContext";
import { APP_ROLE } from "../../lib/authz";
import { mapVisualizationService } from "../../services/mapVisualizationService";

type ResultMode = "tree" | "species" | "height" | "age" | "validation";
const MODES: ReadonlyArray<{ id: ResultMode; label: string; description: string; color: string; icon: LucideIcon }> = [
  { id: "tree", label: "Tree detection", description: "Crowns and confidence", color: "#167755", icon: TreePine },
  { id: "species", label: "Species", description: "Taxonomy distribution", color: "#6854A6", icon: Leaf },
  { id: "height", label: "Canopy height", description: "Vertical structure", color: "#277C9B", icon: Ruler },
  { id: "age", label: "Age approximation", description: "Modeled ranges", color: "#A66A2C", icon: Hourglass },
  { id: "validation", label: "Validation", description: "Review status", color: "#B44852", icon: ShieldCheck },
];
const BUILDABLE_LAYERS: ReadonlyArray<{ id: LayerResource["layer_type"]; label: string }> = [
  { id: "tree_points", label: "Tree points" },
  { id: "species_map", label: "Species map" },
  { id: "canopy_height", label: "Canopy height" },
  { id: "orthomosaic", label: "Orthomosaic" },
];

export function MissionResultsMapPage() {
  const { missionId = "" } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const missionPrefix = profile?.role === APP_ROLE.environmentalSpecialist ? "environment" : "research";

  const [mode, setMode] = useState<ResultMode>("tree");
  const [selectedMissionId, setSelectedMissionId] = useState(missionId);
  const [missions, setMissions] = useState<MissionResource[]>([]);
  const [missionCode, setMissionCode] = useState("");
  const [features, setFeatures] = useState<GeoJSON.Feature[]>([]);
  const [treeMetaById, setTreeMetaById] = useState<Map<string, TreeObservationResource>>(new Map());
  const [speciesMap, setSpeciesMap] = useState<Record<string, string>>({});
  const [configuredLayers, setConfiguredLayers] = useState<LayerResource[]>([]);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [speciesFilter, setSpeciesFilter] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [building, setBuilding] = useState(false);
  const [buildSelection, setBuildSelection] = useState<LayerResource["layer_type"][]>(["tree_points", "species_map", "canopy_height"]);

  useEffect(() => {
    setSelectedMissionId(missionId);
  }, [missionId]);

  const activeMissionId = selectedMissionId || missionId;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [result, layers, scopes, missionDetail, missionList, treeList] = await Promise.all([
        mapVisualizationService.results(activeMissionId),
        resultsApi.listLayers(activeMissionId),
        validationApi.scopes().catch(() => null),
        operationsApi.getMission(activeMissionId).catch(() => null),
        operationsApi.listMissions({ per_page: 100 }).catch(() => []),
        resultsApi.listTrees({ mission_id: activeMissionId, include: "source_media", per_page: 100 }).catch(() => []),
      ]);
      if (scopes?.species) {
        setSpeciesMap(Object.fromEntries(scopes.species.map((item) => [item.species_id, item.scientific_name])));
      }
      setMissions(missionList);
      setMissionCode(missionDetail?.mission.mission_code ?? activeMissionId);
      setFeatures(result.features ?? []);
      setTreeMetaById(new Map(treeList.map((item) => [item.tree_observation_id, item])));
      setConfiguredLayers(layers);
    } catch (failure: unknown) { setError(failure instanceof Error ? failure.message : "AI results unavailable"); }
    finally { setLoading(false); }
  }, [activeMissionId]);
  useEffect(() => { void load(); }, [load]);

  const buildLayers = async () => {
    if (!buildSelection.length) return;
    setBuilding(true);
    setError("");
    setNotice("");
    try {
      const job = await resultsApi.buildLayers(activeMissionId, { layer_types: buildSelection });
      setNotice(`Layer build queued as job ${job.job_id}. Existing layers remain visible while refreshed outputs are generated.`);
      await load();
    } catch (failure: unknown) { setError(failure instanceof Error ? failure.message : "The layer build could not be queued."); }
    finally { setBuilding(false); }
  };

  const enrichedFeatures = useMemo<GeoJSON.Feature[]>(() => features.map((feature) => {
    const props = (feature.properties ?? {}) as Record<string, unknown>;
    const obsId = String(props.tree_observation_id ?? feature.id ?? "");
    const treeMeta = treeMetaById.get(obsId);
    const spId = typeof (treeMeta?.final_species_id ?? props.final_species_id) === "string"
      ? String(treeMeta?.final_species_id ?? props.final_species_id)
      : "";
    const resolvedSpecies = (spId && speciesMap[spId]) || props.species || null;
    return {
      ...feature,
      properties: {
        ...props,
        mission_id: activeMissionId,
        mission_code: missionCode || activeMissionId,
        ...(resolvedSpecies ? { species: resolvedSpecies, species_name: resolvedSpecies } : {}),
        ...(treeMeta?.created_at ? { created_at: treeMeta.created_at } : {}),
        ...(treeMeta?.bounding_box ? { bounding_box: treeMeta.bounding_box } : {}),
        ...(treeMeta?.source_media?.file_type ? { source_file_type: treeMeta.source_media.file_type } : {}),
      },
    };
  }), [activeMissionId, features, missionCode, speciesMap, treeMetaById]);

  const speciesOptions = useMemo(() => {
    const seen = new Map<string, string>();
    let hasUnclassified = false;
    for (const feat of enrichedFeatures) {
      const spId = feat.properties?.final_species_id ? String(feat.properties.final_species_id) : "";
      if (spId) {
        seen.set(spId, speciesMap[spId] ?? String(feat.properties?.species_name ?? spId));
      } else {
        hasUnclassified = true;
      }
    }
    return [
      ...(hasUnclassified ? [{ id: "__unclassified__", label: "Unclassified" }] : []),
      ...[...seen.entries()].map(([id, label]) => ({ id, label })),
    ];
  }, [enrichedFeatures, speciesMap]);

  const hasFilters = Boolean(dateFrom || dateTo || speciesFilter || (selectedMissionId && selectedMissionId !== missionId));

  const filteredFeatures = useMemo<GeoJSON.Feature[]>(() => enrichedFeatures.filter((feat) => {
    const props = (feat.properties ?? {}) as Record<string, unknown>;
    if (speciesFilter === "__unclassified__") {
      if (props.final_species_id) return false;
    } else if (speciesFilter) {
      if (String(props.final_species_id ?? "") !== speciesFilter) return false;
    }
    if (dateFrom || dateTo) {
      const createdAt = typeof props.created_at === "string" ? new Date(props.created_at) : null;
      if (!createdAt || Number.isNaN(createdAt.getTime())) return false;
      if (dateFrom && createdAt < new Date(`${dateFrom}T00:00:00Z`)) return false;
      if (dateTo && createdAt > new Date(`${dateTo}T23:59:59Z`)) return false;
    }
    return true;
  }), [dateFrom, dateTo, enrichedFeatures, speciesFilter]);

  const resetFilters = () => {
    setDateFrom("");
    setDateTo("");
    setSpeciesFilter("");
    if (missionId && selectedMissionId !== missionId) {
      setSelectedMissionId(missionId);
    }
  };

  const current = MODES.find((item) => item.id === mode)!;
  const layer = useMemo<SpatialLayer[]>(() => [{ id: mode, label: current.label, color: current.color, features: filteredFeatures }], [current, filteredFeatures, mode]);
  const lowConfidence = filteredFeatures.filter((feature) => Number(feature.properties?.detection_confidence ?? 1) < .65).length;
  const validated = filteredFeatures.filter((feature) => ["validated", "corrected"].includes(String(feature.properties?.validation_status))).length;
  const species = new Set(filteredFeatures.map((feature) => feature.properties?.species ?? feature.properties?.final_species_id).filter(Boolean)).size;
  const unvalidatedCount = Math.max(0, filteredFeatures.length - validated);

  return <div className="page mission-results-page">
    <PageHeader
      eyebrow="Mission-aware analysis"
      title="AI results explorer"
      description="Interpret detection, species, canopy height, approximate age, and validation evidence without losing mission, flight, model, or source-file provenance."
      actions={<><Link className="button button--outline" to={`/${missionPrefix}/missions/${activeMissionId}`}>Back to mission journey</Link>{profile?.permissions.includes("processing_jobs.create") ? <Button icon={<Layers3 size={16}/>} onClick={() => void buildLayers()} loading={building} disabled={!buildSelection.length}>Build selected layers</Button> : null}</>}
    />

    <section aria-label="Map filters" className="panel" style={{ padding: "14px 16px", marginBottom: "14px" }}>
      <div style={{ display: "grid", gap: "12px", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", alignItems: "end" }}>
        <label className="an-field-label">
          <span><Compass size={11} /> Mission</span>
          <select
            aria-label="Mission"
            className="an-field-select"
            value={activeMissionId}
            onChange={(event) => {
              const nextId = event.target.value;
              setSelectedMissionId(nextId);
              navigate(`/${missionPrefix}/missions/${nextId}/results`);
            }}
          >
            {!missions.length && <option value={activeMissionId}>{missionCode || activeMissionId}</option>}
            {missions.map((item) => (
              <option key={item.mission_id} value={item.mission_id}>
                {item.mission_code} · {item.mission_title}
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
            onChange={(event) => setDateFrom(event.target.value)}
          />
        </label>

        <label className="an-field-label">
          <span><Calendar size={11} /> Date to</span>
          <input
            aria-label="Date to"
            className="an-field-input"
            type="date"
            value={dateTo}
            onChange={(event) => setDateTo(event.target.value)}
          />
        </label>

        <label className="an-field-label">
          <span><Leaf size={11} /> Classification</span>
          <select
            aria-label="Classification"
            className="an-field-select"
            value={speciesFilter}
            onChange={(event) => setSpeciesFilter(event.target.value)}
          >
            <option value="">All classifications</option>
            {speciesOptions.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </label>

        <div>
          <Button icon={<RotateCcw size={14} />} onClick={resetFilters} type="button" variant="outline">
            Reset
          </Button>
        </div>
      </div>
    </section>

    <nav className="result-mode-tabs" aria-label="AI result modes">
      {MODES.map((item) => {
        const Icon = item.icon;
        return <button className={mode === item.id ? "active" : ""} key={item.id} onClick={() => setMode(item.id)} style={{ "--mode-color": item.color } as CSSProperties} type="button"><Icon aria-hidden="true" size={16}/><span><strong>{item.label}</strong><small>{item.description}</small></span></button>;
      })}
    </nav>
    {error ? <section className="enterprise-error"><div><strong>No AI results are available</strong><p>{error.endsWith(".") ? error : `${error}.`} Confirm that an approved flight completed processing.</p></div></section> : null}
    {notice ? <section className="success-message" aria-live="polite">{notice}</section> : null}
    <section className="result-map-grid" style={{ "--mode-color": current.color } as CSSProperties}>
      <div className="panel result-map-surface">
        <div className="result-map-surface__heading">
          <div><span className="section-kicker">Spatial evidence</span><h2>{current.label}</h2></div>
          <span data-testid="mission-map-marker-count">{filteredFeatures.length.toLocaleString()} mapped markers</span>
        </div>
        {loading ? (
          <LoadingState label="Loading mission spatial results" rows={5} />
        ) : (
          <SpatialWorkspaceMap
            emptyMessage={hasFilters ? "No records match the selected filters." : undefined}
            height={590}
            isFiltered={hasFilters}
            layers={layer}
            onFeatureClick={(feat) => {
              const id = feat.properties?.tree_observation_id;
              if (id) navigate(`/results/trees/${id}`);
            }}
            onResetFilters={hasFilters ? resetFilters : undefined}
          />
        )}
      </div>
      <aside className="panel result-insight">
        <span className="section-kicker">{current.label}</span>
        <h2>{filteredFeatures.length.toLocaleString()} {mode === "tree" ? "trees" : "records"}</h2>
        <div className="mini-donut" style={{ "--donut": `${filteredFeatures.length ? validated / filteredFeatures.length * 100 : 0}%`, "--donut-color": current.color } as CSSProperties}><strong>{filteredFeatures.length ? Math.round(validated / filteredFeatures.length * 100) : 0}%</strong><span>{validated > 0 ? "Manually verified" : "validated"}</span></div>
        <dl><div><dt>Species represented</dt><dd>{species}</dd></div><div><dt>Low confidence</dt><dd>{lowConfidence}</dd></div><div><dt>Validated/corrected</dt><dd>{validated}</dd></div><div><dt>Approximation notice</dt><dd>{mode === "age" ? "Required" : "N/A"}</dd></div><div><dt>Condition status</dt><dd>{unvalidatedCount > 0 ? "Not validated - field verification required" : filteredFeatures.length > 0 ? "Manually verified" : "No detections"}</dd></div></dl>
        <p>{mode === "age" ? "Age values are approximate ranges derived from species growth models and canopy-height prerequisites. Missing values indicate Age estimate not available." : "Click a mapped tree to inspect mission, flight, processing job, model version, source media, and validation status."}</p>
      </aside>
    </section>
    <section className="panel table-panel"><div className="panel__header"><div><span className="section-kicker">Map configuration</span><h2>Configured geospatial outputs</h2></div><span>{configuredLayers.length} layers</span></div><div className="table-scroll"><table><thead><tr><th>Layer</th><th>Type</th><th>Default visibility</th><th>Style configuration</th></tr></thead><tbody>{configuredLayers.map((item) => <tr key={item.layer_id}><td><strong>{item.layer_name}</strong></td><td>{item.layer_type.replaceAll("_", " ")}</td><td>{item.is_visible_default ? "Visible" : "Hidden"}</td><td>{item.style_config ? JSON.stringify(item.style_config) : "Default"}</td></tr>)}{!configuredLayers.length ? <tr><td colSpan={4}><EmptyState compact description="Generated layers will appear here when the backend exposes them." title="No configured output layers"/></td></tr> : null}</tbody></table></div></section>
    {profile?.permissions.includes("processing_jobs.create") ? <section className="panel layer-build-panel"><div><h2>Refresh map outputs</h2><p>Choose only the mission layers that need rebuilding. The API queues this work and preserves the current map until replacements are ready.</p></div><div className="layer-build-options">{BUILDABLE_LAYERS.map((item) => <AppCheckbox checked={buildSelection.includes(item.id)} key={item.id} label={item.label} onChange={(event) => setBuildSelection((current) => event.target.checked ? [...current, item.id] : current.filter((value) => value !== item.id))}/>)}</div></section> : null}
  </div>;
}
