export type AiHealthStatus = "unknown" | "online" | "degraded" | "offline";
export type AiEnvironment = "development" | "staging" | "production";
export type AiMediaType = "image" | "video";
export type AiCapabilityGroup = "detection" | "classification" | "analysis";
export type AiCapability = `${AiCapabilityGroup}.${AiMediaType}`;

export interface AiServiceCapability {
  code: AiCapability;
  endpoint: string;
  enabled: boolean;
  discoveredAt: string;
}

export interface AiServiceConnection {
  id: string;
  name: string;
  baseUrl: string;
  authenticationType: "X-API-Key";
  environment: AiEnvironment;
  enabled: boolean;
  credentialState: "Configured";
  healthStatus: AiHealthStatus;
  version: string | null;
  uptimeSeconds: number | null;
  modelsLoaded: Record<string, boolean>;
  lastHealthCheckAt: string | null;
  lastHealthSuccessAt: string | null;
  lastHealthFailureAt: string | null;
  lastHealthError: string | null;
  lastModelSyncAt: string | null;
  createdAt: string;
  updatedAt: string;
  capabilities: AiServiceCapability[];
}

export interface AiModelVersionMetadata {
  version_id: string;
  version: string;
  status: string;
  runtime: string | null;
  input_size: number[] | null;
  supported_classes: string[];
  last_synchronized_at: string | null;
}

export interface AiModelMetadata {
  model_id: string;
  service_id: string;
  name: string;
  external_name: string;
  task_type: "tree_detector" | "species_classifier";
  status: string;
  runtime: string | null;
  input_size: number[] | null;
  supported_classes: string[];
  last_synchronized_at: string | null;
  ai_model_versions: AiModelVersionMetadata[];
}

export interface AiProcessingJobSummary {
  processing_job_id: string;
  service_id: string;
  request_id: string;
  capability: AiCapability;
  job_status: "queued" | "uploading" | "running" | "completed" | "failed" | "cancelled";
  processing_time_ms: number | null;
  error_code: string | null;
  error_message: string | null;
  annotated_output_url: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface AiServiceOverview {
  services: AiServiceConnection[];
  models: AiModelMetadata[];
  jobs: AiProcessingJobSummary[];
}

export interface BoundingBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface AiDetection {
  id: number;
  bbox: BoundingBox;
  confidence: number;
  species?: { name: string; confidence: number };
}

export interface AiFrameResult {
  frame_number: number;
  timestamp_seconds: number;
  tree_count?: number;
  detections?: AiDetection[];
  prediction?: { species: string; confidence: number };
}

export interface AiVideoTree extends AiDetection {
  track_id: number;
  member_track_ids: number[];
  frame_number: number;
  timestamp_seconds: number;
}

export interface AiInferenceResponse {
  success: true;
  request_id: string;
  processing_job_id: string;
  processing_time_ms: number;
  tree_count?: number;
  trees_detected?: number;
  unique_tree_count?: number;
  trees?: AiVideoTree[];
  post_nms_detection_count?: number;
  detections?: AiDetection[];
  prediction?: { species: string; confidence: number };
  species_summary?: Record<string, number>;
  source_frames?: number;
  frames_processed?: number;
  frame_interval?: number;
  per_frame_statistics?: AiFrameResult[];
  annotated_image?: string;
  annotated_video?: string;
  annotated_output_url?: string | null;
}

export interface AiServiceProbe {
  health: {
    status: "healthy" | "degraded";
    version: string;
    uptime_seconds: number;
    timestamp: string;
    models_loaded: Record<string, boolean>;
  };
  models: Record<string, unknown> | AiModelMetadata[];
}

