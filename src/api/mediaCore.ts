import type { Point } from "geojson";
import type { ApiClient, ApiQuery } from "./client";

interface Envelope<T> { data: T; meta?: Record<string, unknown> }

export interface MediaResource {
  media_asset_id: string;
  flight_session_id: string;
  uploaded_by_user_id?: string | null;
  file_name: string;
  file_type: "image" | "video";
  mime_type: string;
  file_size_bytes: number;
  checksum_sha256?: string | null;
  capture_location?: Point | null;
  captured_at?: string | null;
  metadata?: Record<string, unknown> | null;
  quality_score?: number | null;
  quality_status: "pending" | "acceptable" | "rejected" | "needs_recapture";
  notes?: string | null;
  processing_status: "pending" | "queued" | "processing" | "completed" | "failed";
  created_at?: string;
  updated_at?: string;
}

export interface SensorDatasetResource {
  sensor_dataset_id: string;
  flight_session_id: string;
  sensor_id: string;
  dataset_type: "lidar_point_cloud" | "depth_map" | "gps_log" | "imu_log";
  file_name: string;
  file_format: string;
  recorded_start_at?: string | null;
  recorded_end_at?: string | null;
  spatial_reference?: string | null;
  metadata?: Record<string, unknown> | null;
  quality_status?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface UploadSession {
  upload_id: string;
  storage_key: string;
  upload_url?: string;
  parts?: Array<Record<string, unknown>>;
}

export interface MediaUploadWrite {
  file_name: string;
  file_type: "image" | "video";
  mime_type: string;
  file_size_bytes: number;
  checksum_sha256?: string;
  capture_location?: Point;
  captured_at?: string;
  metadata?: Record<string, unknown>;
}

export interface SensorUploadWrite {
  file_name: string;
  dataset_type: SensorDatasetResource["dataset_type"];
  file_format: string;
  sensor_id: string;
  file_size_bytes: number;
  spatial_reference?: string;
  metadata?: Record<string, unknown>;
}

export function createMediaApi(client: ApiClient) {
  const unwrap = async <T,>(request: Promise<Envelope<T>>) => (await request).data;
  return {
    listMedia: (flightId: string, query: ApiQuery = {}) => unwrap(client.request<Envelope<MediaResource[]>>(`/flights/${flightId}/media`, { query })),
    initiateMediaUpload: (flightId: string, body: MediaUploadWrite, idempotencyKey: string) => unwrap(client.request<Envelope<UploadSession>>(`/flights/${flightId}/media/uploads`, { method: "POST", body, idempotencyKey })),
    finalizeMediaUpload: (uploadId: string, body: { parts?: Array<{ part_number: number; etag: string }>; checksum_sha256?: string }, idempotencyKey: string) => unwrap(client.request<Envelope<MediaResource>>(`/media/uploads/${uploadId}/complete`, { method: "POST", body, idempotencyKey })),
    getMedia: (id: string) => unwrap(client.request<Envelope<MediaResource>>(`/media/${id}`)),
    updateMediaQuality: (id: string, body: { quality_score?: number; quality_status: MediaResource["quality_status"]; notes?: string }) => unwrap(client.request<Envelope<MediaResource>>(`/media/${id}/quality`, { method: "PATCH", body })),
    deleteMedia: (id: string) => client.request<void>(`/media/${id}`, { method: "DELETE" }),
    initiateSensorUpload: (flightId: string, body: SensorUploadWrite, idempotencyKey: string) => unwrap(client.request<Envelope<UploadSession>>(`/flights/${flightId}/sensor-datasets/uploads`, { method: "POST", body, idempotencyKey })),
    finalizeSensorUpload: (uploadId: string, body: { checksum_sha256?: string }, idempotencyKey: string) => unwrap(client.request<Envelope<SensorDatasetResource>>(`/sensor-datasets/uploads/${uploadId}/complete`, { method: "POST", body, idempotencyKey })),
  };
}
