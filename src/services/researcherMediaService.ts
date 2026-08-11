import { aiServiceRepository } from "./aiServiceRepository";
import { callAiEdgeJson } from "./fastApiClient";
import type { AiCapability, AiInferenceResponse } from "./fastApiTypes";
import type {
  CapturedAsset,
  CapturedAssetDetail,
  MediaInferenceResult,
  MediaModelRun,
  MediaProcessingJob,
} from "./researcherMediaTypes";
import { supabase } from "./supabaseClient";

type UnknownRecord = Record<string, unknown>;

function record(value: unknown): UnknownRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? value as UnknownRecord : {};
}

function records(value: unknown): UnknownRecord[] {
  return Array.isArray(value) ? value.map(record) : [];
}

function related(value: unknown): UnknownRecord {
  return Array.isArray(value) ? record(value[0]) : record(value);
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

function mapAsset(row: UnknownRecord): CapturedAsset {
  const flight = related(row.flight_sessions);
  const mission = related(flight.survey_missions);
  const site = related(mission.survey_sites);
  const uploader = related(row.uploader);
  return {
    id: text(row.media_id),
    flightId: text(row.flight_session_id),
    missionId: text(flight.mission_id),
    missionCode: text(mission.mission_code, "Mission"),
    missionTitle: text(mission.title, "Untitled mission"),
    siteId: text(mission.site_id),
    siteName: text(site.name, "Unknown site"),
    flightCode: text(flight.sortie_code, "Flight"),
    flightReviewStatus: text(flight.review_status),
    fileName: text(row.file_name, "Unnamed media"),
    storagePath: text(row.storage_path),
    mimeType: typeof row.mime_type === "string" ? row.mime_type : null,
    mediaType: text(row.file_type),
    fileSizeBytes: numberOrNull(row.file_size_bytes),
    checksum: typeof row.checksum_sha256 === "string" ? row.checksum_sha256 : null,
    capturedAt: typeof row.captured_at === "string" ? row.captured_at : null,
    uploadedAt: text(row.created_at),
    uploaderId: typeof row.uploaded_by === "string" ? row.uploaded_by : null,
    uploaderName: text(uploader.display_name, text(uploader.email, "Unknown uploader")),
    uploadStatus: text(row.upload_status),
    processingStatus: text(row.processing_status, "ready_for_processing") as CapturedAsset["processingStatus"],
    readinessBlockCode: typeof row.readiness_block_code === "string" ? row.readiness_block_code : null,
    readinessBlockMessage: typeof row.readiness_block_message === "string" ? row.readiness_block_message : null,
    readinessDetails: record(row.readiness_details),
    qualityStatus: text(row.quality_status, "unreviewed"),
    qualityScore: numberOrNull(row.quality_score),
    altitudeM: numberOrNull(row.altitude_m),
    captureLocation: row.capture_location ?? null,
    metadata: record(row.metadata),
  };
}

const assetSelection = `
  media_id, flight_session_id, file_name, storage_path, file_type, mime_type,
  file_size_bytes, checksum_sha256, captured_at, created_at, uploaded_by,
  upload_status, processing_status, readiness_block_code, readiness_block_message, readiness_details,
  quality_status, quality_score, altitude_m, capture_location, metadata,
  uploader:users!media_assets_uploaded_by_fkey(display_name,email),
  flight_sessions!inner(
    mission_id, sortie_code, review_status,
    survey_missions!inner(
      mission_id, mission_code, title, site_id,
      survey_sites!inner(site_id,name)
    )
  )
`;

function mapResult(row: UnknownRecord): MediaInferenceResult {
  return {
    id: text(row.inference_result_id),
    frameNumber: numberOrNull(row.frame_number),
    detectionIndex: numberOrNull(row.detection_index),
    boundingBox: row.bounding_box ? record(row.bounding_box) : null,
    detectionConfidence: numberOrNull(row.detection_confidence),
    speciesName: typeof row.predicted_species_name === "string" ? row.predicted_species_name : null,
    speciesConfidence: numberOrNull(row.species_confidence),
    validationStatus: text(row.validation_status),
    treeObservationId: typeof row.tree_observation_id === "string" ? row.tree_observation_id : null,
  };
}

function mapRun(row: UnknownRecord, versionLabels: Map<string, string>): MediaModelRun {
  const versionId = text(row.model_version_id);
  return {
    id: text(row.model_run_id),
    versionId,
    versionLabel: versionLabels.get(versionId) ?? versionId,
    runType: text(row.run_type),
    status: text(row.run_status),
    processingTimeMs: numberOrNull(row.processing_time_ms),
  };
}

async function signedUrl(bucket: string, path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 900);
  if (error) return null;
  return data.signedUrl;
}

export const researcherMediaService = {
  async list(): Promise<CapturedAsset[]> {
    const { data, error } = await supabase.from("media_assets")
      .select(assetSelection)
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(`Captured media could not be loaded: ${error.message}`);
    const assets = records(data).map(mapAsset);
    const chunks: CapturedAsset[][] = [];
    for (let index = 0; index < assets.length; index += 100) chunks.push(assets.slice(index, index + 100));
    await Promise.all(chunks.map(async (chunk) => {
      const { data: urls } = await supabase.storage.from("media-assets")
        .createSignedUrls(chunk.map((asset) => asset.storagePath), 900);
      urls?.forEach((item, index) => { chunk[index].previewUrl = item.signedUrl; });
    }));
    return assets;
  },

  async detail(mediaId: string): Promise<CapturedAssetDetail> {
    const assetQuery = supabase.from("media_assets")
      .select(assetSelection)
      .eq("media_id", mediaId)
      .single();
    const jobsQuery = supabase.from("processing_jobs")
      .select(`
        processing_job_id, service_id, request_id, capability, job_status,
        attempt_number, retry_of_job_id, result_persistence_status, persistence_error,
        processing_time_ms, annotated_output_path, error_code, error_message,
        created_at, started_at, completed_at, output_summary
      `)
      .eq("source_media_id", mediaId)
      .order("created_at", { ascending: false });
    const resultsQuery = supabase.from("ai_inference_results")
      .select(`
        inference_result_id, processing_job_id, frame_number, detection_index,
        bounding_box, detection_confidence, predicted_species_name,
        species_confidence, validation_status, tree_observation_id
      `)
      .eq("source_media_id", mediaId)
      .order("frame_number", { ascending: true });
    const runsQuery = supabase.from("model_runs")
      .select(`
        model_run_id, processing_job_id, model_version_id, run_type,
        run_status, processing_time_ms
      `)
      .eq("input_media_id", mediaId)
      .order("started_at", { ascending: false });

    const [assetResponse, jobsResponse, resultsResponse, runsResponse, overview] = await Promise.all([
      assetQuery,
      jobsQuery,
      resultsQuery,
      runsQuery,
      aiServiceRepository.overview(),
    ]);
    if (assetResponse.error || !assetResponse.data) {
      throw new Error(assetResponse.error?.message ?? "The captured media asset was not found or is not accessible.");
    }
    if (jobsResponse.error) throw new Error(`Processing history could not be loaded: ${jobsResponse.error.message}`);
    if (resultsResponse.error) throw new Error(`Inference results could not be loaded: ${resultsResponse.error.message}`);
    if (runsResponse.error) throw new Error(`Model-run provenance could not be loaded: ${runsResponse.error.message}`);

    const asset = mapAsset(record(assetResponse.data));
    const resultsByJob = new Map<string, MediaInferenceResult[]>();
    records(resultsResponse.data).forEach((row) => {
      const jobId = text(row.processing_job_id);
      resultsByJob.set(jobId, [...(resultsByJob.get(jobId) ?? []), mapResult(row)]);
    });
    const versionLabels = new Map<string, string>();
    overview.models.forEach((model) => model.ai_model_versions.forEach((version) => {
      versionLabels.set(version.version_id, `${model.name} · ${version.version}`);
    }));
    const runsByJob = new Map<string, MediaModelRun[]>();
    records(runsResponse.data).forEach((row) => {
      const jobId = text(row.processing_job_id);
      runsByJob.set(jobId, [...(runsByJob.get(jobId) ?? []), mapRun(row, versionLabels)]);
    });
    const jobRows = records(jobsResponse.data);
    const outputUrls = await Promise.all(jobRows.map((row) =>
      signedUrl("ai-results", typeof row.annotated_output_path === "string" ? row.annotated_output_path : null)
    ));
    const jobs: MediaProcessingJob[] = jobRows.map((row, index) => {
      const id = text(row.processing_job_id);
      return {
        id,
        serviceId: typeof row.service_id === "string" ? row.service_id : null,
        requestId: typeof row.request_id === "string" ? row.request_id : null,
        capability: typeof row.capability === "string" ? row.capability as AiCapability : null,
        status: text(row.job_status),
        attemptNumber: numberOrNull(row.attempt_number) ?? 1,
        retryOfJobId: typeof row.retry_of_job_id === "string" ? row.retry_of_job_id : null,
        resultPersistenceStatus: text(row.result_persistence_status, "pending"),
        persistenceError: typeof row.persistence_error === "string" ? row.persistence_error : null,
        processingTimeMs: numberOrNull(row.processing_time_ms),
        annotatedOutputPath: typeof row.annotated_output_path === "string" ? row.annotated_output_path : null,
        annotatedOutputUrl: outputUrls[index],
        errorCode: typeof row.error_code === "string" ? row.error_code : null,
        errorMessage: typeof row.error_message === "string" ? row.error_message : null,
        createdAt: text(row.created_at),
        startedAt: typeof row.started_at === "string" ? row.started_at : null,
        completedAt: typeof row.completed_at === "string" ? row.completed_at : null,
        outputSummary: record(row.output_summary),
        results: resultsByJob.get(id) ?? [],
        modelRuns: runsByJob.get(id) ?? [],
      };
    });
    const previewUrl = await signedUrl("media-assets", asset.storagePath);
    if (!previewUrl) throw new Error("A secure preview URL could not be created for this media asset.");
    return { asset, jobs, previewUrl, services: overview.services };
  },

  process(input: {
    mediaId: string;
    serviceId: string;
    capability: AiCapability;
    retryOfJobId?: string;
  }): Promise<AiInferenceResponse> {
    const requestId = crypto.randomUUID();
    return callAiEdgeJson<AiInferenceResponse>("process-asset", {
      media_id: input.mediaId,
      service_id: input.serviceId,
      capability: input.capability,
      ...(input.retryOfJobId ? { retry_of_job_id: input.retryOfJobId } : {}),
    }, requestId);
  },

  subscribe(mediaId: string, onChange: () => void): () => void {
    const channel = supabase.channel(`researcher-media-${mediaId}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "media_assets",
        filter: `media_id=eq.${mediaId}`,
      }, onChange)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "processing_jobs",
        filter: `source_media_id=eq.${mediaId}`,
      }, onChange)
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  },
};
