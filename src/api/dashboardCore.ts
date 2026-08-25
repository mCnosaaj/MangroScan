import type { ApiClient, ApiQuery } from "./client";
import type { LayerResource } from "./resultsCore";

interface Envelope<T> { data: T }

export interface DashboardOverviewResource {
  missions: { total: number; by_status: { planned: number; in_progress: number; completed: number; cancelled: number; failed: number } };
  trees: { total: number; validated: number; unvalidated: number; rejected: number };
  species: { distinct: number };
  validation: { sessions: number; open_sessions: number; completed_sessions: number; ground_truth_records: number };
  processing: { jobs: number; queued: number; running: number; completed: number; failed: number; cancelled: number };
}

export interface DashboardMeasurementSummary { sample_size: number; minimum: string | null; maximum: string | null; average: string | null; unit: string }
export interface DashboardAccuracyResource { species_accuracy: string | null; count_precision: string | null; count_recall: string | null; count_f1: string | null; height_rmse: string | null; age_mae: string | null }

export interface MissionDashboardResource {
  counts: { trees: number; validated_trees: number; unvalidated_trees: number; rejected_trees: number; validation_sessions: number; ground_truth_records: number; processing_jobs: number };
  species: Array<{ species_id: string; scientific_name: string; common_name: string | null; tree_count: number; percentage: string }>;
  height: DashboardMeasurementSummary;
  age: DashboardMeasurementSummary;
  accuracy: DashboardAccuracyResource;
  layers: LayerResource[];
}

export function createDashboardApi(client: ApiClient) {
  const unwrap = async <T,>(request: Promise<Envelope<T>>) => (await request).data;
  return {
    overview: (query: ApiQuery = {}) => unwrap(client.request<Envelope<DashboardOverviewResource>>("/dashboard/overview", { query })),
    mission: (missionId: string) => unwrap(client.request<Envelope<MissionDashboardResource>>(`/dashboard/missions/${missionId}`)),
  };
}
