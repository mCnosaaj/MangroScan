import { ArrowLeft, Database, FileImage, MapPinned } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { SpatialWorkspaceMap, type SpatialLayer } from "../../components/maps/SpatialWorkspaceMap";
import { workflowService } from "../../services/workflowService";

type DetailRecord = Record<string, unknown>;
type DetailTab = "detection" | "species" | "height" | "age" | "validation";

const tabs: Array<{ id: DetailTab; label: string }> = [
  { id: "detection", label: "Detection" },
  { id: "species", label: "Species predictions" },
  { id: "height", label: "Canopy height" },
  { id: "age", label: "Approximate age" },
  { id: "validation", label: "Validation history" },
];

const text = (record: DetailRecord, key: string, fallback = "Not available") => String(record[key] ?? fallback);
const number = (record: DetailRecord, key: string) => {
  const result = Number(record[key]);
  return Number.isFinite(result) ? result : null;
};
const confidence = (record: DetailRecord, key: string) => {
  const value = number(record, key);
  return value == null ? "Not available" : `${(value * 100).toFixed(1)}%`;
};

function DataTable({ rows, columns, empty }: {
  rows: DetailRecord[];
  columns: Array<{ key: string; label: string; render?: (row: DetailRecord) => string }>;
  empty: string;
}) {
  return <div className="table-scroll"><table><thead><tr>{columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr></thead><tbody>
    {rows.map((row, index) => <tr key={String(row[columns[0].key] ?? index)}>{columns.map((column) => <td key={column.key}>{column.render ? column.render(row) : text(row, column.key)}</td>)}</tr>)}
    {!rows.length && <tr><td colSpan={columns.length}><div className="table-empty"><strong>{empty}</strong><span>Complete the relevant processing or validation step to populate this evidence.</span></div></td></tr>}
  </tbody></table></div>;
}

export function TreeResultDetailPage() {
  const { treeObservationId = "" } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab") as DetailTab | null;
  const activeTab = tabs.some((tab) => tab.id === requestedTab) ? requestedTab! : "detection";
  const [data, setData] = useState<DetailRecord | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError("");
    void workflowService.tree(treeObservationId)
      .then((result) => { if (current) setData(result); })
      .catch((failure: unknown) => { if (current) setError(failure instanceof Error ? failure.message : "Tree result unavailable"); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [treeObservationId]);

  const observation = (data?.observation ?? {}) as DetailRecord;
  const mission = (data?.mission ?? {}) as DetailRecord;
  const site = (data?.site ?? {}) as DetailRecord;
  const flight = (data?.flight ?? {}) as DetailRecord;
  const model = (data?.model ?? {}) as DetailRecord;
  const job = (data?.processing_job ?? {}) as DetailRecord;
  const run = (data?.model_run ?? {}) as DetailRecord;
  const source = (data?.source_media ?? {}) as DetailRecord;
  const species = (data?.species_predictions ?? []) as DetailRecord[];
  const heights = (data?.height_estimations ?? []) as DetailRecord[];
  const ages = (data?.age_estimations ?? []) as DetailRecord[];
  const validations = (data?.validation_matches ?? []) as DetailRecord[];
  const map = data?.map as GeoJSON.FeatureCollection | undefined;
  const mapLayers = useMemo<SpatialLayer[]>(() => [{
    id: "tree",
    label: "Tree location and crown",
    features: map?.features ?? [],
  }], [map?.features]);

  return <div className="page tree-result-detail-page">
    <PageHeader
      eyebrow={`${text(site, "name")} · ${text(mission, "code")} · ${text(flight, "code")}`}
      title={text(observation, "tree_code", "Tree result")}
      description="Mission-contextual detection, ranked species predictions, height estimates, approximate age, source evidence, model provenance, and validation history."
      actions={<Link className="button button--outline" to={`/research/analysis/tree-detection?mission=${text(mission, "id", "")}`}><ArrowLeft size={15}/> Back to analysis</Link>}
    />
    {loading && <div className="analysis-loading" role="status">Loading tree provenance from Supabase…</div>}
    {error && <section className="enterprise-error"><div><strong>Tree result could not be loaded</strong><p>{error}</p></div></section>}
    {data && !loading && <>
      <section className="tree-detail-context">
        <article className="panel"><MapPinned/><span>Survey context</span><strong>{text(site, "name")}</strong><small>{text(mission, "code")} · {text(flight, "code")}</small></article>
        <article className="panel"><Database/><span>Model provenance</span><strong>{text(model, "name")}</strong><small>{text(model, "version")} · {text(run, "run_status")}</small></article>
        <article className="panel"><FileImage/><span>Source evidence</span><strong>{text(source, "file_name")}</strong><small>{text(source, "quality_status")}</small></article>
        <article className="panel"><span>Validation</span><StatusBadge status={text(observation, "validation_status", "unvalidated")}/><small>{validations.length} linked match records</small></article>
      </section>

      <section className="panel tree-detail-map">
        <div className="panel__header"><div><span className="section-kicker">Object location</span><h2>Tree and crown geometry</h2></div></div>
        <SpatialWorkspaceMap height={360} layers={mapLayers}/>
      </section>

      <nav className="tree-detail-tabs" aria-label="Tree result evidence">
        {tabs.map((tab) => <button aria-current={activeTab === tab.id ? "page" : undefined} className={activeTab === tab.id ? "active" : ""} key={tab.id} onClick={() => setSearchParams({ tab: tab.id })}>{tab.label}</button>)}
      </nav>

      {activeTab === "detection" && <section className="panel tree-detail-section">
        <div className="panel__header"><div><span className="section-kicker">Original model output</span><h2>Detection evidence</h2></div></div>
        <dl className="tree-detail-grid">
          <div><dt>Tree code</dt><dd>{text(observation, "tree_code")}</dd></div>
          <div><dt>Detection confidence</dt><dd>{confidence(observation, "detection_confidence")}</dd></div>
          <div><dt>Model run</dt><dd>{text(run, "model_run_id")}</dd></div>
          <div><dt>Processing job</dt><dd>{text(job, "processing_job_id")}</dd></div>
          <div><dt>Bounding box</dt><dd>{observation.bounding_box ? JSON.stringify(observation.bounding_box) : "Not available"}</dd></div>
          <div><dt>Crown polygon</dt><dd>{observation.crown_polygon ? "Preserved with observation" : "Not available"}</dd></div>
        </dl>
      </section>}

      {activeTab === "species" && <section className="panel table-panel tree-detail-section"><div className="panel__header"><div><span className="section-kicker">Ranked predictions</span><h2>Species classification evidence</h2></div></div><DataTable empty="No species predictions" rows={species} columns={[
        { key: "rank_no", label: "Rank" },
        { key: "predicted_species", label: "Predicted species" },
        { key: "confidence_score", label: "Confidence", render: (row) => confidence(row, "confidence_score") },
        { key: "corrected_species", label: "Corrected species" },
        { key: "validation_status", label: "Validation" },
        { key: "model_run_id", label: "Model run" },
      ]}/></section>}

      {activeTab === "height" && <section className="panel table-panel tree-detail-section"><div className="panel__header"><div><span className="section-kicker">Structural estimate</span><h2>Canopy-height evidence</h2></div></div><DataTable empty="No canopy-height estimates" rows={heights} columns={[
        { key: "height_m", label: "Height", render: (row) => `${text(row, "height_m")} m` },
        { key: "method", label: "Method" },
        { key: "confidence_score", label: "Confidence", render: (row) => confidence(row, "confidence_score") },
        { key: "source_dataset_id", label: "Sensor dataset" },
        { key: "ground_truth_height_m", label: "Ground truth" },
        { key: "error_m", label: "Error" },
      ]}/></section>}

      {activeTab === "age" && <section className="panel table-panel tree-detail-section"><div className="panel__header"><div><span className="section-kicker">Approximation only</span><h2>Approximate-age evidence</h2></div></div><DataTable empty="No approximate-age estimates" rows={ages} columns={[
        { key: "estimated_age_years", label: "Central estimate", render: (row) => `≈ ${text(row, "estimated_age_years")} years` },
        { key: "min_age_years", label: "Minimum" },
        { key: "max_age_years", label: "Maximum" },
        { key: "growth_model", label: "Growth model" },
        { key: "confidence_score", label: "Confidence", render: (row) => confidence(row, "confidence_score") },
        { key: "assumptions", label: "Assumptions" },
      ]}/></section>}

      {activeTab === "validation" && <section className="panel table-panel tree-detail-section"><div className="panel__header"><div><span className="section-kicker">Ground-truth history</span><h2>Validation matches</h2></div></div><DataTable empty="No validation matches" rows={validations} columns={[
        { key: "decision", label: "Decision" },
        { key: "distance_error_m", label: "Spatial error" },
        { key: "height_error_m", label: "Height error" },
        { key: "age_error_years", label: "Age error" },
        { key: "species_correct", label: "Species correct" },
        { key: "matched_at", label: "Matched" },
      ]}/></section>}
    </>}
  </div>;
}
