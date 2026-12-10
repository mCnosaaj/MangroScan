import type { ApiClient, ApiQuery } from "./client";

interface Envelope<T> { data: T; meta?: Record<string, unknown> }

export interface AiServiceResource {
  ai_service_id: string;
  service_name: string;
  base_url: string;
  environment: string;
  enabled: boolean;
  health_status: string;
  service_version?: string | null;
  capabilities?: string[] | Record<string, unknown> | null;
  last_health_checked_at?: string | null;
  last_synchronized_at?: string | null;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface AiOverviewResource {
  services: AiServiceResource[];
  models: { total: number; deployed: number; versions: number };
  jobs: { total: number; queued: number; running: number; completed: number; failed: number };
}

export interface AiServiceHealthProbe {
  service_id?: string;
  status: "healthy" | "degraded";
  version: string;
  latency_ms?: number;
  uptime_seconds: number;
  timestamp: string;
  models_loaded: Record<string, boolean>;
}

export interface AiModelResource {
  model_id: string;
  ai_service_id?: string;
  model_name: string;
  model_type: "species_classifier" | "tree_detector" | "height_estimator" | "age_estimator";
  framework?: string | null;
  description?: string | null;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface AiModelVersionResource {
  model_version_id: string;
  model_id: string;
  version_label: string;
  training_provenance?: Record<string, unknown> | null;
  accuracy?: number | null;
  precision_score?: number | null;
  recall_score?: number | null;
  f1_score?: number | null;
  rmse?: number | null;
  is_deployed: boolean;
  release_notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ProcessingJobResource {
  processing_job_id: string;
  mission_id: string;
  flight_session_id?: string | null;
  job_type: "image_quality" | "detection" | "classification" | "photogrammetry" | "full_pipeline";
  job_status: "pending" | "queued" | "running" | "completed" | "failed" | "cancelled";
  attempt_number?: number | null;
  input_summary?: Record<string, unknown> | unknown[] | null;
  output_summary?: Record<string, unknown> | unknown[] | null;
  started_at?: string | null;
  completed_at?: string | null;
  failed_at?: string | null;
  error_message?: string | null;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ModelRunResource {
  model_run_id: string;
  processing_job_id: string;
  model_version_id: string;
  run_type: string;
  input_media_id?: string | null;
  parameters?: Record<string, unknown> | null;
  started_at?: string | null;
  completed_at?: string | null;
  run_status: string;
  created_at?: string;
}

export interface ProcessingJobDetail {
  job: ProcessingJobResource;
  model_runs: ModelRunResource[];
  output_summary: Record<string, unknown> | unknown[] | null;
}

export function createAiApi(client: ApiClient) {
  const unwrap = async <T,>(request: Promise<Envelope<T>>) => (await request).data;
  return {
    getServiceOverview: () => unwrap(client.request<Envelope<AiOverviewResource>>("/admin/ai-services")),
    registerService: (body: { service_name: string; base_url: string; api_key: string; environment: string; enabled: boolean }) => unwrap(client.request<Envelope<AiServiceResource>>("/admin/ai-services", { method: "POST", body })),
    testService: (id: string) => unwrap(client.request<Envelope<AiServiceHealthProbe>>(`/admin/ai-services/${id}/test`, { method: "POST" })),
    synchronizeService: (id: string) => unwrap(client.request<Envelope<{ service_id: string; models_synced: number; capabilities?: string[] }>>(`/admin/ai-services/${id}/synchronize`, { method: "POST" })),
    rotateServiceCredential: (id: string, apiKey: string) => client.request<void>(`/admin/ai-services/${id}/credentials`, { method: "POST", body: { api_key: apiKey } }),
    deleteService: (id: string) => unwrap(client.request<Envelope<{ deleted: boolean; service_id: string }>>(`/admin/ai-services/${id}`, { method: "DELETE" })),
    listModels: (query: ApiQuery = {}) => unwrap(client.request<Envelope<AiModelResource[]>>("/ai-models", { query })),
    getModel: (id: string) => unwrap(client.request<Envelope<{ model: AiModelResource; versions: AiModelVersionResource[] }>>(`/ai-models/${id}`)),
    updateModel: (id: string, body: { model_name?: string; model_type?: string; framework?: string; description?: string }) => unwrap(client.request<Envelope<AiModelResource>>(`/ai-models/${id}`, { method: "PUT", body })),
    deleteModel: (id: string) => unwrap(client.request<Envelope<{ deleted: boolean; model_id: string }>>(`/ai-models/${id}`, { method: "DELETE" })),
    deployModelVersion: (modelId: string, versionId: string, releaseNotes?: string) => unwrap(client.request<Envelope<AiModelVersionResource>>(`/ai-models/${modelId}/versions/${versionId}/deploy`, { method: "POST", body: releaseNotes?.trim() ? { release_notes: releaseNotes.trim() } : {} })),
    listJobs: (query: ApiQuery = {}) => unwrap(client.request<Envelope<ProcessingJobResource[]>>("/processing-jobs", { query })),
    createJob: (body: { mission_id: string; flight_session_id?: string; job_type: "detection" | "classification" | "full_pipeline"; media_ids: string[]; parameters?: Record<string, unknown> | unknown[] }, idempotencyKey: string) => unwrap(client.request<Envelope<{ processing_job_id: string; job_status: "queued" }>>("/processing-jobs", { method: "POST", body, idempotencyKey })),
    getJob: (id: string) => unwrap(client.request<Envelope<ProcessingJobDetail>>(`/processing-jobs/${id}`)),
    retryJob: (id: string, reason: string | undefined, idempotencyKey: string) => unwrap(client.request<Envelope<ProcessingJobResource>>(`/processing-jobs/${id}/retry`, { method: "POST", body: reason ? { reason } : {}, idempotencyKey })),
    cancelJob: (id: string, reason?: string) => unwrap(client.request<Envelope<ProcessingJobResource>>(`/processing-jobs/${id}/cancel`, { method: "POST", body: reason?.trim() ? { reason: reason.trim() } : {} })),
  };
}
