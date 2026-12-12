import { Link } from "react-router-dom";
import type { TreeDetailResource } from "../../api/results";
import type { ValidationMatch, ValidationObservation } from "../../services/validationWorkflowService";
import { DetectionVisualInspector } from "../evidence/DetectionVisualInspector";

function quantity(value: unknown, unit: string) {
  return value != null && value !== "" && Number.isFinite(Number(value)) ? `${Number(value)} ${unit}` : "Unavailable";
}

export function TreeReviewEvidence({ observation, detail, match, spatialPrefix, canReadMedia, modelUnavailable }: {
  observation: ValidationObservation;
  detail: TreeDetailResource | null;
  match?: ValidationMatch;
  spatialPrefix: string;
  canReadMedia: boolean;
  modelUnavailable: boolean;
}) {
  const prediction = detail?.species_predictions[0];
  const height = detail?.height_estimations[0];
  const age = detail?.age_estimations[0];
  const snapshot = match?.original_prediction;
  const datasetId = observation.source_dataset_id ?? height?.source_dataset_id;
  const segmentId = observation.bounding_box?.spatial_tree_id;
  const spatial = observation.bounding_box?.source === "e57_spatial_pipeline";
  const confidence = prediction?.confidence_score;
  const sourceName = prediction?.predicted_species_name ?? snapshot?.ai_category ?? observation.ai_category;
  return <div className="tree-review-evidence">
    {spatial && datasetId && canReadMedia ? <p>
      <Link className="button button--outline" to={`/${spatialPrefix}/spatial-datasets/${encodeURIComponent(datasetId)}${typeof segmentId === "string" ? `?tree=${encodeURIComponent(segmentId)}` : ""}`}>
        Open E57 scan and tree segment
      </Link>
    </p> : observation.source_media_id && canReadMedia ? <DetectionVisualInspector
      aiCategory={observation.ai_category} aiConfidence={observation.ai_confidence} boundingBox={observation.bounding_box}
      compact confidence={observation.detection_confidence} crownPolygon={observation.crown_geometry}
      rejectionReason={observation.rejection_reason} sourceFileName={observation.source_file_name}
      sourceFileType={observation.source_file_type} sourceMediaId={observation.source_media_id} speciesLabel={observation.species}
      treeCode={observation.tree_code} validationStatus={observation.validation_status}
      verifiedAt={observation.verified_at} verifiedByName={observation.verified_by_name}/>
      : <p className="specialist-review__muted">{spatial ? "E57 source preview unavailable in this session." : "No accessible image or video is linked to this observation."}</p>}

    <section aria-label="Original model output" className="tree-review-values">
      <h3>{spatial ? "Source scan measurements" : "Original model output"}</h3>
      <dl>
        <dt>Category</dt><dd>{typeof sourceName === "string" ? sourceName : "Unavailable"}</dd>
        <dt>Detection confidence</dt><dd>{observation.detection_confidence == null ? "Unavailable" : `${(observation.detection_confidence * 100).toFixed(1)}%`}</dd>
        {confidence != null && <><dt>Species confidence</dt><dd>{(Number(confidence) * 100).toFixed(1)}%</dd></>}
        <dt>Height</dt><dd>{quantity(snapshot?.height_m ?? height?.height_meters, "m")}</dd>
        <dt>Estimated age</dt><dd>{quantity(snapshot?.estimated_age_years ?? age?.estimated_age_years, "years")}</dd>
        {height?.method && <><dt>Height method</dt><dd>{height.method.replaceAll("_", " ")}</dd></>}
        {height?.measurement_notes && <><dt>Measurement limitations</dt><dd>{height.measurement_notes}</dd></>}
      </dl>
      {modelUnavailable && <p className="specialist-review__muted">Detailed model results could not be retrieved.</p>}
    </section>
  </div>;
}
