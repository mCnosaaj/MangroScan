import { aiApi } from "../api/ai";
import { mediaApi } from "../api/media";
import { resultsApi } from "../api/results";
import type { AiCapability, AiDetection, AiInferenceResponse } from "./fastApiTypes";
import { FastApiIntegrationError } from "./fastApiClient";

export interface RunAiInferenceInput {
  serviceId: string;
  missionId: string;
  flightSessionId: string;
  sourceMediaId?: string;
  capability: AiCapability;
  file: File;
}

export type AiJobStatus = "queued" | "running" | "completed" | "failed";

export function createInferenceRequestId(): string {
  return crypto.randomUUID();
}

function jobType(capability: AiCapability): "detection" | "classification" | "full_pipeline" {
  if (capability.startsWith("detection.")) return "detection";
  if (capability.startsWith("classification.")) return "classification";
  return "full_pipeline";
}

function mediaType(file: File): "image" | "video" {
  return file.type.startsWith("video/") ? "video" : "image";
}

async function uploadMedia(input: RunAiInferenceInput): Promise<string> {
  const type = mediaType(input.file);
  const session = await mediaApi.initiateMediaUpload(input.flightSessionId, {
    file_name: input.file.name,
    file_type: type,
    mime_type: input.file.type,
    file_size_bytes: input.file.size,
  }, createInferenceRequestId());
  if (!session.upload_url) throw new FastApiIntegrationError("Laravel did not provide a private upload URL.", { code: "MEDIA_UPLOAD_URL_MISSING", status: 502 });
  const upload = await fetch(session.upload_url, { method: "PUT", body: input.file, headers: input.file.type ? { "Content-Type": input.file.type } : undefined });
  if (!upload.ok) throw new FastApiIntegrationError(`Media upload failed (HTTP ${upload.status}).`, { code: "MEDIA_UPLOAD_FAILED", status: upload.status });
  const finalized = await mediaApi.finalizeMediaUpload(session.upload_id, {}, createInferenceRequestId());
  return finalized.media_asset_id;
}

function outputResponse(job: Awaited<ReturnType<typeof aiApi.getJob>>, trees: Awaited<ReturnType<typeof resultsApi.listTrees>>): AiInferenceResponse {
  const output = job.output_summary && typeof job.output_summary === "object" && !Array.isArray(job.output_summary) ? job.output_summary as Record<string, unknown> : {};
  const detections: AiDetection[] = trees.map((tree, index) => {
    const bbox = tree.bounding_box && typeof tree.bounding_box === "object" ? tree.bounding_box as Record<string, unknown> : null;
    const number = (value: unknown) => typeof value === "number" ? value : 0;
    return {
      id: index + 1,
      bbox: { x1: number(bbox?.x1), y1: number(bbox?.y1), x2: number(bbox?.x2), y2: number(bbox?.y2) },
      confidence: Number(tree.detection_confidence ?? 0),
      ...(tree.final_species_id ? { species: { name: tree.final_species_id, confidence: Number(tree.detection_confidence ?? 0) } } : {}),
    };
  });
  const speciesSummary = trees.reduce<Record<string, number>>((summary, tree) => {
    if (tree.final_species_id) summary[tree.final_species_id] = (summary[tree.final_species_id] ?? 0) + 1;
    return summary;
  }, {});
  const started = job.job.started_at ? Date.parse(job.job.started_at) : 0;
  const completed = job.job.completed_at ? Date.parse(job.job.completed_at) : started;
  return {
    success: true,
    request_id: String(output.request_id ?? crypto.randomUUID()),
    processing_job_id: job.job.processing_job_id,
    processing_time_ms: Math.max(0, completed - started),
    tree_count: trees.length,
    trees_detected: trees.length,
    detections,
    species_summary: Object.keys(speciesSummary).length ? speciesSummary : undefined,
    ...(typeof output.annotated_output_url === "string" ? { annotated_output_url: output.annotated_output_url } : {}),
    ...(typeof output.processing_time_ms === "number" ? { processing_time_ms: output.processing_time_ms } : {}),
  };
}

export async function runAiInference(input: RunAiInferenceInput, requestId = createInferenceRequestId(), onStatus?: (status: AiJobStatus) => void): Promise<AiInferenceResponse> {
  const sourceMediaId = input.sourceMediaId || await uploadMedia(input);
  return runAiInferenceForMedia({ ...input, sourceMediaId }, requestId, onStatus);
}

export async function runAiInferenceForMedia(input: Omit<RunAiInferenceInput, "file"> & { sourceMediaId: string; mediaType?: "image" | "video" }, requestId = createInferenceRequestId(), onStatus?: (status: AiJobStatus) => void): Promise<AiInferenceResponse> {
  const queued = await aiApi.createJob({
    mission_id: input.missionId,
    flight_session_id: input.flightSessionId,
    job_type: jobType(input.capability),
    media_ids: [input.sourceMediaId],
    parameters: { capability: input.capability, media_type: input.mediaType ?? (input.capability.endsWith(".video") ? "video" : "image"), service_id: input.serviceId },
  }, requestId);
  onStatus?.("queued");
  let detail = await aiApi.getJob(queued.processing_job_id);
  let delay = 1000;
  for (let attempt = 0; attempt < 120 && ["pending", "queued", "running"].includes(detail.job.job_status); attempt += 1) {
    if (detail.job.job_status === "queued" || detail.job.job_status === "running") onStatus?.(detail.job.job_status);
    await new Promise((resolve) => window.setTimeout(resolve, delay));
    detail = await aiApi.getJob(queued.processing_job_id);
    delay = Math.min(10_000, Math.round(delay * 1.25));
  }
  if (detail.job.job_status === "failed") {
    throw new FastApiIntegrationError(detail.job.error_message ?? "The AI processing job failed.", { code: "AI_JOB_FAILED", requestId, status: 502 });
  }
  if (detail.job.job_status !== "completed") {
    throw new FastApiIntegrationError("The AI processing job did not complete before the polling window expired.", { code: "AI_JOB_TIMEOUT", requestId, status: 504 });
  }
  const trees = await resultsApi.listTrees({ mission_id: input.missionId, flight_id: input.flightSessionId, per_page: 100 });
  return outputResponse(detail, trees);
}
