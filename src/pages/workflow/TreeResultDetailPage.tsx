import { ArrowLeft, Database, FileImage, MapPinned } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { DetectionVisualInspector } from "../../components/evidence/DetectionVisualInspector";
import { PageHeader } from "../../components/common/PageHeader";
import { LoadingState } from "../../components/common/LoadingState";
import { StatusBadge } from "../../components/common/StatusBadge";
import { SpatialWorkspaceMap, type SpatialLayer } from "../../components/maps/SpatialWorkspaceMap";
import { useAuth } from "../../context/AuthContext";
import { queryClient } from "../../lib/queryClient";
import { invalidateAnalysisCache } from "../../services/analyticsService";
import { workflowService } from "../../services/workflowService";
import { formatBboxCoords, formatVideoSegmentLabel, parseBoundingBoxMeta } from "../../utils/detectionEvidence";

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
  columns: Array<{ key: string; label: string; render?: (row: DetailRecord) => React.ReactNode }>;
  empty: string;
}) {
  return <div className="table-scroll"><table><thead><tr>{columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr></thead><tbody>
    {rows.map((row, index) => <tr key={String(row[columns[0].key] ?? index)}>{columns.map((column) => <td key={column.key}>{column.render ? column.render(row) : text(row, column.key)}</td>)}</tr>)}
    {!rows.length && <tr><td colSpan={columns.length}><div className="table-empty"><strong>{empty}</strong><span>Complete the relevant processing or validation step to populate this evidence.</span></div></td></tr>}
  </tbody></table></div>;
}

export function TreeResultDetailPage() {
  const { profile } = useAuth();
  const { treeObservationId = "" } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab") as DetailTab | null;
  const activeTab = tabs.some((tab) => tab.id === requestedTab) ? requestedTab! : "detection";
  const [data, setData] = useState<DetailRecord | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const reloadTree = () => {
    if (!profile || !treeObservationId) return;
    const mId = typeof data?.mission === "object" && data?.mission && "id" in data.mission ? String((data.mission as DetailRecord).id ?? "") : "";
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: ["tree-species", treeObservationId] }),
      queryClient.invalidateQueries({ queryKey: ["tree-heights", treeObservationId] }),
      queryClient.invalidateQueries({ queryKey: ["tree-ages", treeObservationId] }),
      invalidateAnalysisCache(mId || undefined),
    ]).then(() => workflowService.tree(treeObservationId, profile.permissions)).then(setData).catch(() => undefined);
  };

  useEffect(() => {
    if (!profile || !treeObservationId) return;
    let current = true;
    setLoading(true);
    setError("");
    void workflowService.tree(treeObservationId, profile.permissions)
      .then((result) => { if (current) setData(result); })
      .catch((failure: unknown) => { if (current) setError(failure instanceof Error ? failure.message : "Tree result unavailable"); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [profile, treeObservationId]);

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
  const map = data?.map as GeoJSON.FeatureCollection | undefined;
  const bboxMeta = useMemo(
    () => parseBoundingBoxMeta((observation.bounding_box as Record<string, unknown> | null | undefined) ?? null),
    [observation.bounding_box],
  );
  const workspace = profile?.role === "environmental_specialist" ? "environment" : "research";
  const backAnalysisPath = `/${workspace}/analysis/tree-detection?mission=${text(mission, "id", "")}`;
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
      actions={<Link className="button button--outline" to={backAnalysisPath}><ArrowLeft size={15}/> Back to analysis</Link>}
    />
    {loading && <LoadingState label="Loading tree provenance" rows={5}/>}
    {error && <section className="enterprise-error"><div><strong>Tree result could not be loaded</strong><p>{error}</p></div></section>}
    {data && !loading && <>
      <section className="tree-detail-context">
        <article className="panel"><MapPinned/><span>Survey context</span><strong>{text(site, "name")}</strong><small>{text(mission, "code")} · {text(flight, "code")}</small></article>
        <article className="panel"><Database/><span>Model provenance</span><strong>{text(model, "name")}</strong><small>{text(model, "version")} · {text(run, "run_status")}</small></article>
        <article className="panel"><FileImage/><span>Source evidence</span><strong>{text(source, "file_name")}</strong><small>{text(source, "quality_status")}</small></article>
        <article className="panel"><span>Validation</span><StatusBadge status={text(observation, "validation_status", "unvalidated")}/><small>Mutation workflow Under Construction</small></article>
      </section>

      <section className="panel tree-detail-map">
        <div className="panel__header"><div><span className="section-kicker">Object location</span><h2>Tree and crown geometry</h2></div></div>
        <SpatialWorkspaceMap height={360} layers={mapLayers} showSingleMarkerLabel/>
      </section>

      <nav className="tree-detail-tabs" aria-label="Tree result evidence">
        {tabs.map((tab) => <button aria-current={activeTab === tab.id ? "page" : undefined} className={activeTab === tab.id ? "active" : ""} key={tab.id} onClick={() => setSearchParams({ tab: tab.id })}>{tab.label}</button>)}
      </nav>

      {activeTab === "detection" && <section className="panel tree-detail-section space-y-5">
        <div className="panel__header"><div><span className="section-kicker">Original model output</span><h2>Detection visual &amp; evidence</h2></div></div>
        <DetectionVisualInspector
          aiCategory={typeof observation.ai_category === "string" ? observation.ai_category : null}
          aiConfidence={number(observation, "ai_confidence")}
          boundingBox={(observation.bounding_box as Record<string, unknown> | null | undefined) ?? null}
          confidence={number(observation, "detection_confidence")}
          crownPolygon={(observation.crown_polygon as GeoJSON.Geometry | null | undefined) ?? null}
          flightSessionId={typeof observation.flight_session_id === "string" ? observation.flight_session_id : (typeof flight.id === "string" ? flight.id : null)}
          missionId={typeof mission.id === "string" ? mission.id : null}
          onReprocessed={reloadTree}
          rejectionReason={typeof observation.rejection_reason === "string" ? observation.rejection_reason : null}
          sourceFileName={typeof source.file_name === "string" ? source.file_name : null}
          sourceFileType={typeof source.file_type === "string" ? source.file_type : null}
          sourceMediaId={typeof observation.source_media_id === "string" ? observation.source_media_id : (typeof source.media_asset_id === "string" ? source.media_asset_id : null)}
          speciesLabel={
            (typeof observation.final_species_name === "string" ? observation.final_species_name : null) ??
            (typeof species[0]?.predicted_species === "string" ? String(species[0].predicted_species) : null)
          }
          treeCode={text(observation, "tree_code")}
          validationStatus={typeof observation.validation_status === "string" ? observation.validation_status : null}
          verifiedAt={typeof observation.verified_at === "string" ? observation.verified_at : null}
          verifiedByName={typeof observation.verified_by_name === "string" ? observation.verified_by_name : null}
        />
        <dl className="tree-detail-grid">
          <div><dt>Tree code</dt><dd>{text(observation, "tree_code")}</dd></div>
          <div><dt>Detection confidence</dt><dd>{confidence(observation, "detection_confidence")}</dd></div>
          <div><dt>Video part / frame</dt><dd>{formatVideoSegmentLabel(bboxMeta, typeof source.file_type === "string" ? source.file_type : null)}</dd></div>
          <div><dt>Bounding box coordinates</dt><dd style={{ fontFamily: "var(--font-mono)" }}>{formatBboxCoords(bboxMeta)}</dd></div>
          <div><dt>Instance segmentation</dt><dd>{bboxMeta.segmentationPolygon.length >= 3 ? `${bboxMeta.segmentationPolygon.length} polygon vertices preserved` : (observation.crown_polygon ? "GIS crown polygon preserved" : "Not available")}</dd></div>
          <div><dt>Model run / Job</dt><dd>{text(run, "model_run_id")} · {text(job, "processing_job_id", "Direct run")}</dd></div>
        </dl>
      </section>}

      {activeTab === "species" && <section className="panel table-panel tree-detail-section"><div className="panel__header"><div><span className="section-kicker">Ranked predictions</span><h2>Species classification evidence</h2></div></div><DataTable empty="No species predictions" rows={species.length ? species : (observation.final_species_name || observation.ai_category ? [{
        classification_result_id: observation.tree_observation_id ?? "primary",
        rank_no: 1,
        predicted_species: observation.final_species_name ?? observation.ai_category,
        confidence_score: observation.ai_confidence ?? observation.detection_confidence,
        corrected_species: null,
        ai_category: observation.ai_category,
        validation_status: observation.validation_status ?? "unvalidated",
        model_run_id: observation.model_run_id,
        is_ai_generated: Boolean(observation.model_run_id || observation.ai_category),
      }] : [])} columns={[
        { key: "rank_no", label: "Rank" },
        {
          key: "predicted_species",
          label: "Predicted species",
          render: (row) => {
            const speciesId = typeof row.predicted_species_id === "string" ? row.predicted_species_id : null;
            const name = <em className="scientific-name" style={{ fontWeight: 600 }}>{text(row, "predicted_species")}</em>;
            return <div className="flex flex-col gap-0.5">
              {speciesId ? <Link to={`/${workspace}/species/${encodeURIComponent(speciesId)}`}>{name}</Link> : name}
              {row.predicted_common_name ? <small className="table-subtext">{text(row, "predicted_common_name")}</small> : null}
              {row.ai_category && String(row.ai_category) !== String(row.predicted_species) ? (
                <small className="table-subtext">AI model class: {text(row, "ai_category")}</small>
              ) : null}
            </div>;
          },
        },
        { key: "confidence_score", label: "Confidence", render: (row) => confidence(row, "confidence_score") },
        { key: "corrected_species", label: "Corrected species", render: (row) => row.corrected_species ? <em className="scientific-name">{text(row, "corrected_species")}</em> : "None" },
        {
          key: "validation_status",
          label: "Validation",
          render: (row) => {
            const status = text(row, "validation_status", "unvalidated");
            const isAiGenerated = Boolean(row.is_ai_generated ?? row.model_run_id ?? row.ai_category);
            return (
              <div className="flex flex-wrap items-center gap-1.5">
                {isAiGenerated ? <span className="status-badge status-badge--ai">AI generated</span> : null}
                <StatusBadge status={status} />
              </div>
            );
          },
        },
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

      {activeTab === "validation" && <section className="panel tree-detail-section"><div className="panel__header"><div><h2>Validation matches</h2></div></div><div className="contextual-empty"><strong>Under Construction</strong><p>Validation sessions, ground-truth records, and matching workflows are currently being integrated. Original AI predictions remain visible and unchanged.</p></div></section>}
    </>}
  </div>;
}
