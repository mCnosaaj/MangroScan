import { Hourglass, Layers3, Leaf, Ruler, ShieldCheck, TreePine, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link, useParams } from "react-router-dom";
import { resultsApi, type LayerResource } from "../../api/results";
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
  const { profile } = useAuth();
  const [mode, setMode] = useState<ResultMode>("tree");
  const [features, setFeatures] = useState<GeoJSON.Feature[]>([]);
  const [speciesMap, setSpeciesMap] = useState<Record<string, string>>({});
  const [configuredLayers, setConfiguredLayers] = useState<LayerResource[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [building, setBuilding] = useState(false);
  const [buildSelection, setBuildSelection] = useState<LayerResource["layer_type"][]>(["tree_points", "species_map", "canopy_height"]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [result, layers, scopes] = await Promise.all([
        mapVisualizationService.results(missionId),
        resultsApi.listLayers(missionId),
        validationApi.scopes().catch(() => null),
      ]);
      if (scopes?.species) {
        setSpeciesMap(Object.fromEntries(scopes.species.map((item) => [item.species_id, item.scientific_name])));
      }
      setFeatures(result.features ?? []);
      setConfiguredLayers(layers);
    } catch (failure: unknown) { setError(failure instanceof Error ? failure.message : "AI results unavailable"); }
    finally { setLoading(false); }
  }, [missionId]);
  useEffect(() => { void load(); }, [load]);

  const buildLayers = async () => {
    if (!buildSelection.length) return;
    setBuilding(true);
    setError("");
    setNotice("");
    try {
      const job = await resultsApi.buildLayers(missionId, { layer_types: buildSelection });
      setNotice(`Layer build queued as job ${job.job_id}. Existing layers remain visible while refreshed outputs are generated.`);
      await load();
    } catch (failure: unknown) { setError(failure instanceof Error ? failure.message : "The layer build could not be queued."); }
    finally { setBuilding(false); }
  };

  const enrichedFeatures = useMemo<GeoJSON.Feature[]>(() => features.map((feature) => {
    const props = (feature.properties ?? {}) as Record<string, unknown>;
    const spId = typeof props.final_species_id === "string" ? props.final_species_id : "";
    const resolvedSpecies = (spId && speciesMap[spId]) || props.species || null;
    return {
      ...feature,
      properties: {
        ...props,
        ...(resolvedSpecies ? { species: resolvedSpecies, species_name: resolvedSpecies } : {}),
      },
    };
  }), [features, speciesMap]);

  const current = MODES.find((item) => item.id === mode)!;
  const layer = useMemo<SpatialLayer[]>(() => [{ id: mode, label: current.label, color: current.color, features: enrichedFeatures }], [current, enrichedFeatures, mode]);
  const lowConfidence = enrichedFeatures.filter((feature) => Number(feature.properties?.detection_confidence ?? 1) < .65).length;
  const validated = enrichedFeatures.filter((feature) => ["validated", "corrected"].includes(String(feature.properties?.validation_status))).length;
  const species = new Set(enrichedFeatures.map((feature) => feature.properties?.species ?? feature.properties?.final_species_id).filter(Boolean)).size;
  const unvalidatedCount = Math.max(0, enrichedFeatures.length - validated);
  const missionPrefix = profile?.role === APP_ROLE.environmentalSpecialist ? "environment" : "research";

  return <div className="page mission-results-page">
    <PageHeader
      eyebrow="Mission-aware analysis"
      title="AI results explorer"
      description="Interpret detection, species, canopy height, approximate age, and validation evidence without losing mission, flight, model, or source-file provenance."
      actions={<><Link className="button button--outline" to={`/${missionPrefix}/missions/${missionId}`}>Back to mission journey</Link>{profile?.permissions.includes("processing_jobs.create") ? <Button icon={<Layers3 size={16}/>} onClick={() => void buildLayers()} loading={building} disabled={!buildSelection.length}>Build selected layers</Button> : null}</>}
    />
    <nav className="result-mode-tabs" aria-label="AI result modes">
      {MODES.map((item) => {
        const Icon = item.icon;
        return <button className={mode === item.id ? "active" : ""} key={item.id} onClick={() => setMode(item.id)} style={{ "--mode-color": item.color } as CSSProperties} type="button"><Icon aria-hidden="true" size={16}/><span><strong>{item.label}</strong><small>{item.description}</small></span></button>;
      })}
    </nav>
    {error ? <section className="enterprise-error"><div><strong>No AI results are available</strong><p>{error.endsWith(".") ? error : `${error}.`} Confirm that an approved flight completed processing.</p></div></section> : null}
    {notice ? <section className="success-message" aria-live="polite">{notice}</section> : null}
    <section className="result-map-grid" style={{ "--mode-color": current.color } as CSSProperties}>
      <div className="panel result-map-surface"><div className="result-map-surface__heading"><div><span className="section-kicker">Spatial evidence</span><h2>{current.label}</h2></div><span>{current.description}</span></div>{loading ? <LoadingState label="Loading mission spatial results" rows={5}/> : <SpatialWorkspaceMap layers={layer} height={590}/>}</div>
      <aside className="panel result-insight">
        <span className="section-kicker">{current.label}</span>
        <h2>{enrichedFeatures.length.toLocaleString()} {mode === "tree" ? "trees" : "records"}</h2>
        <div className="mini-donut" style={{ "--donut": `${enrichedFeatures.length ? validated / enrichedFeatures.length * 100 : 0}%`, "--donut-color": current.color } as CSSProperties}><strong>{enrichedFeatures.length ? Math.round(validated / enrichedFeatures.length * 100) : 0}%</strong><span>{validated > 0 ? "Manually verified" : "validated"}</span></div>
        <dl><div><dt>Species represented</dt><dd>{species}</dd></div><div><dt>Low confidence</dt><dd>{lowConfidence}</dd></div><div><dt>Validated/corrected</dt><dd>{validated}</dd></div><div><dt>Approximation notice</dt><dd>{mode === "age" ? "Required" : "N/A"}</dd></div><div><dt>Condition status</dt><dd>{unvalidatedCount > 0 ? "Not validated - field verification required" : enrichedFeatures.length > 0 ? "Manually verified" : "No detections"}</dd></div></dl>
        <p>{mode === "age" ? "Age values are approximate ranges derived from species growth models and canopy-height prerequisites. Missing values indicate Age estimate not available." : "Click a mapped tree to inspect mission, flight, processing job, model version, source media, and validation status."}</p>
      </aside>
    </section>
    <section className="panel table-panel"><div className="panel__header"><div><span className="section-kicker">Map configuration</span><h2>Configured geospatial outputs</h2></div><span>{configuredLayers.length} layers</span></div><div className="table-scroll"><table><thead><tr><th>Layer</th><th>Type</th><th>Default visibility</th><th>Style configuration</th></tr></thead><tbody>{configuredLayers.map((item) => <tr key={item.layer_id}><td><strong>{item.layer_name}</strong></td><td>{item.layer_type.replaceAll("_", " ")}</td><td>{item.is_visible_default ? "Visible" : "Hidden"}</td><td>{item.style_config ? JSON.stringify(item.style_config) : "Default"}</td></tr>)}{!configuredLayers.length ? <tr><td colSpan={4}><EmptyState compact description="Generated layers will appear here when the backend exposes them." title="No configured output layers"/></td></tr> : null}</tbody></table></div></section>
    {profile?.permissions.includes("processing_jobs.create") ? <section className="panel layer-build-panel"><div><h2>Refresh map outputs</h2><p>Choose only the mission layers that need rebuilding. The API queues this work and preserves the current map until replacements are ready.</p></div><div className="layer-build-options">{BUILDABLE_LAYERS.map((item) => <AppCheckbox checked={buildSelection.includes(item.id)} key={item.id} label={item.label} onChange={(event) => setBuildSelection((current) => event.target.checked ? [...current, item.id] : current.filter((value) => value !== item.id))}/>)}</div></section> : null}
  </div>;
}
