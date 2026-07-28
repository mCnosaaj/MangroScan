import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link, useParams } from "react-router-dom";
import { PageHeader } from "../../components/common/PageHeader";
import { SpatialWorkspaceMap, type SpatialLayer } from "../../components/maps/SpatialWorkspaceMap";
import { mapVisualizationService } from "../../services/mapVisualizationService";

const MODES = [
  { id: "tree", label: "Tree Detection", color: "#167755" },
  { id: "species", label: "Species", color: "#7b5dc7" },
  { id: "height", label: "Canopy Height", color: "#2686b8" },
  { id: "age", label: "Age Approximation", color: "#c17b2b" },
  { id: "validation", label: "Validation", color: "#d04e58" },
] as const;

export function MissionResultsMapPage() {
  const { missionId = "" } = useParams();
  const [mode, setMode] = useState<(typeof MODES)[number]["id"]>("tree");
  const [features, setFeatures] = useState<GeoJSON.Feature[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true); setError("");
    void mapVisualizationService.results(missionId)
      .then((result) => setFeatures(result.features ?? []))
      .catch((failure: unknown) => setError(failure instanceof Error ? failure.message : "AI results unavailable"))
      .finally(() => setLoading(false));
  }, [missionId]);

  const current = MODES.find((item) => item.id === mode)!;
  const layer = useMemo<SpatialLayer[]>(() => [{ id: mode, label: current.label, color: current.color, features }], [current, features, mode]);
  const lowConfidence = features.filter((feature) => Number(feature.properties?.detection_confidence ?? 1) < .65).length;
  const validated = features.filter((feature) => ["validated", "corrected"].includes(String(feature.properties?.validation_status))).length;
  const species = new Set(features.map((feature) => feature.properties?.species).filter(Boolean)).size;

  return <div className="page mission-results-page">
    <PageHeader
      eyebrow="Mission-aware analysis"
      title="AI Results Explorer"
      description="Interpret detection, species, canopy height, approximate age, and validation evidence without losing mission, flight, model, or source-file provenance."
      actions={<Link className="button button--outline" to={`/research/missions/${missionId}`}>Back to mission</Link>}
    />
    <nav className="result-mode-tabs" aria-label="AI result modes">
      {MODES.map((item) => <button className={mode === item.id ? "active" : ""} key={item.id} onClick={() => setMode(item.id)} style={{ "--mode-color": item.color } as CSSProperties}>{item.label}</button>)}
    </nav>
    {error && <section className="enterprise-error"><div><strong>No AI results are available</strong><p>{error}. Confirm that an approved flight completed processing.</p></div></section>}
    <section className="result-map-grid">
      <div>{loading ? <div className="map-loading" role="status">Loading mission spatial results…</div> : <SpatialWorkspaceMap layers={layer} height={590}/>}</div>
      <aside className="panel result-insight">
        <span className="section-kicker">{current.label}</span>
        <h2>{features.length.toLocaleString()} trees</h2>
        <div className="mini-donut" style={{ "--donut": `${features.length ? validated / features.length * 100 : 0}%`, "--donut-color": current.color } as CSSProperties}><strong>{features.length ? Math.round(validated / features.length * 100) : 0}%</strong><span>validated</span></div>
        <dl>
          <div><dt>Species represented</dt><dd>{species}</dd></div>
          <div><dt>Low confidence</dt><dd>{lowConfidence}</dd></div>
          <div><dt>Validated/corrected</dt><dd>{validated}</dd></div>
          <div><dt>Approximation notice</dt><dd>{mode === "age" ? "Required" : "N/A"}</dd></div>
        </dl>
        <p>{mode === "age" ? "Age values are approximate ranges derived from species growth models and canopy-height prerequisites." : "Click a mapped tree to inspect mission, flight, processing job, model version, source media, and validation status."}</p>
      </aside>
    </section>
  </div>;
}
