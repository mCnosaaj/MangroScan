import type { AiCapability, AiMediaType, AiServiceConnection } from "./fastApiTypes";

export type MediaProcessingStatus =
  | "not_ready"
  | "blocked"
  | "ready_for_processing"
  | "queued"
  | "processing"
  | "completed"
  | "failed"
  | "needs_review"
  | "validated";

export interface CapturedAsset {
  id: string;
  flightId: string;
  missionId: string;
  missionCode: string;
  missionTitle: string;
  siteId: string;
  siteName: string;
  flightCode: string;
  flightReviewStatus: string;
  fileName: string;
  storagePath: string;
  mimeType: string | null;
  mediaType: string;
  fileSizeBytes: number | null;
  checksum: string | null;
  capturedAt: string | null;
  uploadedAt: string;
  uploaderId: string | null;
  uploaderName: string;
  uploadStatus: string;
  processingStatus: MediaProcessingStatus;
  readinessBlockCode: string | null;
  readinessBlockMessage: string | null;
  readinessDetails: Record<string, unknown>;
  qualityStatus: string;
  qualityScore: number | null;
  altitudeM: number | null;
  captureLocation: unknown;
  metadata: Record<string, unknown>;
  previewUrl?: string | null;
}

export interface MediaInferenceResult {
  id: string;
  frameNumber: number | null;
  detectionIndex: number | null;
  boundingBox: Record<string, unknown> | null;
  detectionConfidence: number | null;
  speciesName: string | null;
  speciesConfidence: number | null;
  validationStatus: string;
  treeObservationId: string | null;
}

export interface MediaModelRun {
  id: string;
  versionId: string;
  versionLabel: string;
  runType: string;
  status: string;
  processingTimeMs: number | null;
}

export interface MediaProcessingJob {
  id: string;
  serviceId: string | null;
  requestId: string | null;
  capability: AiCapability | null;
  status: string;
  attemptNumber: number;
  retryOfJobId: string | null;
  resultPersistenceStatus: string;
  persistenceError: string | null;
  processingTimeMs: number | null;
  annotatedOutputPath: string | null;
  annotatedOutputUrl: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  outputSummary: Record<string, unknown>;
  results: MediaInferenceResult[];
  modelRuns: MediaModelRun[];
}

export interface CapturedAssetDetail {
  asset: CapturedAsset;
  jobs: MediaProcessingJob[];
  previewUrl: string | null;
  services: AiServiceConnection[];
}

export interface CapabilityChoice {
  group: "analysis" | "detection" | "classification";
  code: AiCapability;
  title: string;
  description: string;
  recommended: boolean;
  available: boolean;
  endpoint: string | null;
}

const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp"];
const VIDEO_EXTENSIONS = [".mp4", ".mov", ".avi", ".webm"];

export function mediaKind(mimeType: string | null, fileName: string): AiMediaType | null {
  const mime = mimeType?.toLowerCase() ?? "";
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  const name = fileName.toLowerCase();
  if (IMAGE_EXTENSIONS.some((extension) => name.endsWith(extension))) return "image";
  if (VIDEO_EXTENSIONS.some((extension) => name.endsWith(extension))) return "video";
  return null;
}

export function capabilityChoices(
  asset: Pick<CapturedAsset, "mimeType" | "fileName">,
  service: AiServiceConnection | null,
): CapabilityChoice[] {
  const kind = mediaKind(asset.mimeType, asset.fileName) ?? "image";
  const definitions = [
    {
      group: "analysis" as const,
      title: "Combined Analysis",
      description: kind === "video"
        ? "Track trees across frames, with species estimates where the evidence supports them."
        : "Detect and count trees, then classify species in one persisted run.",
      recommended: true,
    },
    {
      group: "detection" as const,
      title: "Detection and Counting",
      description: kind === "video"
        ? "Track detections across frames to estimate the number of unique trees in the video."
        : "Detect tree crowns and persist confidence-scored bounding boxes.",
      recommended: false,
    },
    {
      group: "classification" as const,
      title: "Species Classification",
      description: "Classify an image or video that is intentionally focused on an isolated tree.",
      recommended: false,
    },
  ];
  return definitions.map((definition) => {
    const code = `${definition.group}.${kind}` as AiCapability;
    const capability = service?.capabilities.find((item) => item.code === code);
    return {
      ...definition,
      code,
      available: Boolean(service?.enabled && service.healthStatus !== "offline" && capability?.enabled),
      endpoint: capability?.endpoint ?? null,
    };
  });
}

export function activeJob(jobs: MediaProcessingJob[]): MediaProcessingJob | null {
  return jobs.find((job) => ["queued", "uploading", "running"].includes(job.status)) ?? null;
}

export function processingBlockReason(
  asset: CapturedAsset,
  jobs: MediaProcessingJob[],
  choice: CapabilityChoice | null,
): string | null {
  if (asset.uploadStatus !== "uploaded") return "The mobile upload has not completed.";
  if (asset.processingStatus === "blocked" || asset.processingStatus === "not_ready") {
    return asset.readinessBlockMessage ?? "The asset is blocked by its mission or flight lifecycle.";
  }
  if (asset.processingStatus !== "ready_for_processing" && !["failed", "completed", "needs_review", "validated"].includes(asset.processingStatus)) {
    return "The asset has not reached the processing-ready state.";
  }
  if (asset.flightReviewStatus !== "approved") return "The flight must be approved.";
  if (!mediaKind(asset.mimeType, asset.fileName)) return "This media format is not supported for inference.";
  if (activeJob(jobs)) return "This asset already has an active processing job.";
  if (!choice?.available) return "The selected capability is not available from this AI service.";
  return null;
}

export function humanFileSize(bytes: number | null): string {
  if (bytes == null) return "Size unavailable";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = units[0];
  for (let index = 1; index < units.length && value >= 1024; index += 1) {
    value /= 1024;
    unit = units[index];
  }
  return `${value.toFixed(value >= 10 ? 1 : 2)} ${unit}`;
}

export function confidenceLabel(value: number | null): string {
  return value == null ? "Not scored" : `${(value * 100).toFixed(1)}%`;
}
