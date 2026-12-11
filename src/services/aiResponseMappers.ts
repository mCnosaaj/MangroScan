import type { AiCapability, AiInferenceResponse, BoundingBox } from "./fastApiTypes";

export interface AiInferenceSummary {
  treeCount: number | null;
  speciesSummary: Record<string, number>;
  resultCount: number;
  annotatedOutputUrl: string | null;
}

export interface AiInferenceResultRow {
  key: string;
  frameNumber: number | null;
  detectionId: number | null;
  boundingBox: BoundingBox | null;
  detectionConfidence: number | null;
  speciesName: string | null;
  speciesConfidence: number | null;
}

export function summarizeInference(response: AiInferenceResponse): AiInferenceSummary {
  const frameResults = response.per_frame_statistics ?? [];
  const frameDetections = frameResults.reduce((total, frame) => total + (frame.detections?.length ?? 0), 0);
  const classificationFrames = frameResults.filter((frame) => frame.prediction).length;
  return {
    treeCount: response.unique_tree_count ?? response.tree_count ?? response.trees_detected ?? null,
    speciesSummary: response.species_summary ?? (
      response.prediction ? { [response.prediction.species]: 1 } : {}
    ),
    resultCount: response.trees?.length ?? response.detections?.length
      ?? (frameDetections || classificationFrames || (response.prediction ? 1 : 0)),
    annotatedOutputUrl: response.annotated_output_url ?? null,
  };
}

export function inferenceResultRows(response: AiInferenceResponse): AiInferenceResultRow[] {
  if (response.trees) {
    return response.trees.map((tree) => ({
      key: `track-${tree.track_id}`,
      frameNumber: tree.frame_number,
      detectionId: tree.track_id,
      boundingBox: tree.bbox,
      detectionConfidence: tree.confidence,
      speciesName: tree.species?.name ?? null,
      speciesConfidence: tree.species?.confidence ?? null,
    }));
  }
  const rows: AiInferenceResultRow[] = [];
  for (const detection of response.detections ?? []) {
    rows.push({
      key: `image-${detection.id}`,
      frameNumber: null,
      detectionId: detection.id,
      boundingBox: detection.bbox,
      detectionConfidence: detection.confidence,
      speciesName: detection.species?.name ?? null,
      speciesConfidence: detection.species?.confidence ?? null,
    });
  }
  for (const frame of response.per_frame_statistics ?? []) {
    for (const detection of frame.detections ?? []) {
      rows.push({
        key: `frame-${frame.frame_number}-${detection.id}`,
        frameNumber: frame.frame_number,
        detectionId: detection.id,
        boundingBox: detection.bbox,
        detectionConfidence: detection.confidence,
        speciesName: detection.species?.name ?? null,
        speciesConfidence: detection.species?.confidence ?? null,
      });
    }
    if (frame.prediction) {
      rows.push({
        key: `frame-${frame.frame_number}-prediction`,
        frameNumber: frame.frame_number,
        detectionId: null,
        boundingBox: null,
        detectionConfidence: null,
        speciesName: frame.prediction.species,
        speciesConfidence: frame.prediction.confidence,
      });
    }
  }
  if (!rows.length && response.prediction) {
    rows.push({
      key: "image-prediction",
      frameNumber: null,
      detectionId: null,
      boundingBox: null,
      detectionConfidence: null,
      speciesName: response.prediction.species,
      speciesConfidence: response.prediction.confidence,
    });
  }
  return rows;
}

export function capabilityGuidance(capability: AiCapability): string {
  if (capability.startsWith("classification.")) {
    return "Direct classification expects one isolated or tightly cropped tree. Do not use a multi-tree survey scene.";
  }
  if (capability.endsWith(".video")) {
    return "Video tracking estimates unique trees across frames. Species are included when the evidence supports a label.";
  }
  if (capability.startsWith("analysis.")) {
    return "Combined analysis detects every visible tree, classifies each crop, and aggregates species counts.";
  }
  return "Detection finds tree bounding boxes and counts without applying species classification.";
}

export function acceptedMedia(capability: AiCapability): string {
  return capability.endsWith(".video") ? "video/mp4,video/quicktime,video/x-msvideo" : "image/jpeg,image/png,image/tiff";
}
