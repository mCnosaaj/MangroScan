import type { ApiClient, ApiQuery } from "./client";

interface Envelope<T> { data: T; meta?: Record<string, unknown> }

export interface TrainingDatasetResource {
  training_dataset_id: string;
  dataset_name: string;
  dataset_type: string;
  source: string;
  description?: string | null;
  version_label?: string | null;
  item_count?: number | null;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface DatasetItemResource {
  dataset_item_id: string;
  training_dataset_id: string;
  media_id?: string | null;
  label_file_path: string;
  label_format: string;
  species_id?: string | null;
  annotation_status: string;
  created_at?: string;
}

export interface AnnotationProjectResource {
  annotation_project_id: string;
  name: string;
  dataset_type: string;
  mission_id?: string | null;
  status: string;
  item_count?: number | null;
  object_count?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface AnnotationObjectInput {
  class_id: string;
  bbox?: Record<string, unknown> | number[];
  polygon?: Record<string, unknown> | number[][];
  attributes?: Record<string, unknown>;
}

export interface AnnotationExportResource {
  export_id: string;
  file_name: string;
  storage_key?: string;
  status?: string;
}

export function createTrainingDataApi(client: ApiClient) {
  const unwrap = async <T,>(request: Promise<Envelope<T>>) => (await request).data;
  return {
    listDatasets: (query: ApiQuery = {}) => unwrap(client.request<Envelope<TrainingDatasetResource[]>>("/training-datasets", { query })),
    createDataset: (body: { dataset_name: string; dataset_type: string; source: string; description?: string; version_label?: string }) =>
      unwrap(client.request<Envelope<TrainingDatasetResource>>("/training-datasets", { method: "POST", body })),
    attachDatasetItem: (datasetId: string, body: { media_id?: string; label_file_path: string; label_format: string; species_id?: string; annotation_status: string }) =>
      unwrap(client.request<Envelope<DatasetItemResource>>(`/training-datasets/${datasetId}/items`, { method: "POST", body })),
    listAnnotationProjects: (query: ApiQuery = {}) => unwrap(client.request<Envelope<AnnotationProjectResource[]>>("/annotation/projects", { query })),
    createAnnotationProject: (body: { name: string; dataset_type: string; mission_id?: string; status: string }) =>
      unwrap(client.request<Envelope<AnnotationProjectResource>>("/annotation/projects", { method: "POST", body })),
    replaceAnnotationObjects: (itemId: string, objects: AnnotationObjectInput[]) =>
      unwrap(client.request<Envelope<{ count: number }>>(`/annotation/items/${itemId}/objects`, { method: "PUT", body: { objects } })),
    createAnnotationExport: (projectId: string, format: "coco" | "yolo" | "csv" | "geojson") =>
      unwrap(client.request<Envelope<AnnotationExportResource>>(`/annotation/projects/${projectId}/exports`, { method: "POST", body: { format } })),
  };
}
