import type { FeatureCollection } from "geojson";
import { supabase } from "./supabaseClient";

export type AnalysisKind =
  | "tree-detection"
  | "species-classification"
  | "canopy-height"
  | "age-approximation";

export interface ResearcherAnalysisFlight {
  flight_session_id: string;
  flight_code: string;
  status: string;
  review_status: string;
  started_at: string | null;
}

export interface ResearcherAnalysisModelVersion {
  model_version_id: string;
  version_label: string;
  model_name: string;
  task_type: string;
}

export interface ResearcherAnalysisMission {
  site_id: string;
  site_name: string;
  mission_id: string;
  mission_code: string;
  mission_title: string;
  mission_status: string;
  planned_start: string;
  coverage_target_ha: number | null;
  coverage_completed_ha: number;
  result_counts: Record<string, number>;
  flights: ResearcherAnalysisFlight[];
  model_versions: ResearcherAnalysisModelVersion[];
}

export interface ResearcherAnalysisScope {
  sites: Array<{
    site_id: string;
    site_code: string;
    site_name: string;
    status: string;
    mission_count: number;
  }>;
  missions: ResearcherAnalysisMission[];
}

export interface AnalysisFilters {
  missionId: string;
  flightId?: string;
  modelVersionId?: string;
  dateFrom?: string;
  dateTo?: string;
  validationStatus?: string;
  confidenceMin?: number;
  confidenceMax?: number;
  page: number;
  pageSize: number;
}

export interface AnalysisContext {
  site_id: string;
  site_code: string;
  site_name: string;
  mission_id: string;
  mission_code: string;
  mission_title: string;
  mission_status: string;
  survey_date: string;
  flight_count: number;
  approved_flights: number;
  coverage_target_ha: number | null;
  coverage_completed_ha: number;
  processing_complete: boolean;
  validation_progress: { total: number; validated: number };
}

export interface AnalysisSummary {
  total: number;
  validated: number;
  high_confidence: number;
  low_confidence: number;
  average: number | null;
  median: number | null;
  minimum: number | null;
  maximum: number | null;
}

export interface AnalysisChartSeries {
  label: string;
  value: number;
  reference?: number | null;
}

export interface AnalysisMapLayers {
  site_boundary: FeatureCollection;
  mission_coverage: FeatureCollection;
  flight_routes: FeatureCollection;
  results: FeatureCollection;
  validation_points: FeatureCollection;
}

export interface AnalysisRecord {
  result_id: string;
  tree_observation_id: string;
  tree_code: string;
  site_id: string;
  site_code: string;
  site_name: string;
  mission_id: string;
  mission_code: string;
  mission_title: string;
  mission_status: string;
  survey_date: string;
  coverage_target_ha: number | null;
  coverage_completed_ha: number;
  flight_session_id: string | null;
  flight_code: string | null;
  flight_review_status: string | null;
  processing_job_id: string | null;
  model_run_id: string | null;
  model_version_id: string | null;
  version_label: string | null;
  model_id: string | null;
  model_name: string | null;
  model_task_type: string | null;
  source_media_id: string | null;
  source_file_name: string | null;
  source_dataset_id: string | null;
  source_product_id: string | null;
  confidence: number | null;
  validation_status: string;
  result_label: string;
  numeric_value: number | null;
  species_name: string | null;
  rank_no: number | null;
  classification_basis: Record<string, unknown> | null;
  estimation_method: string | null;
  ground_truth_height_m: number | null;
  height_error_m: number | null;
  min_age_years: number | null;
  max_age_years: number | null;
  assumptions: string | null;
  ground_truth_age_years: number | null;
  age_error_years: number | null;
  growth_model_name: string | null;
  location: GeoJSON.Geometry;
  crown_polygon: GeoJSON.Geometry | null;
  bounding_box: Record<string, unknown> | null;
  created_at: string;
}

export interface AnalysisPayload {
  kind: AnalysisKind;
  context: AnalysisContext;
  summary: AnalysisSummary;
  charts: {
    confidence_distribution: AnalysisChartSeries[];
    by_flight: AnalysisChartSeries[];
    by_plot: AnalysisChartSeries[];
    by_species: AnalysisChartSeries[];
    validation: AnalysisChartSeries[];
    value_distribution: AnalysisChartSeries[];
    trend: AnalysisChartSeries[];
    ground_truth_comparison: AnalysisChartSeries[];
  };
  layers: AnalysisMapLayers;
  records: AnalysisRecord[];
  total_count: number;
  page: number;
  page_size: number;
  missing_reasons: string[];
}

const RPC_BY_KIND: Record<AnalysisKind, string> = {
  "tree-detection": "get_tree_detection_analysis",
  "species-classification": "get_species_analysis",
  "canopy-height": "get_canopy_height_analysis",
  "age-approximation": "get_age_analysis",
};

export async function getResearcherAnalysisScopes(): Promise<ResearcherAnalysisScope> {
  const { data, error } = await supabase.rpc("get_researcher_analysis_scopes");
  if (error) throw error;
  return data as ResearcherAnalysisScope;
}

export async function getAnalysisPayload(kind: AnalysisKind, filters: AnalysisFilters): Promise<AnalysisPayload> {
  const args: Record<string, unknown> = {
    p_mission_id: filters.missionId,
    p_page: filters.page,
    p_page_size: filters.pageSize,
  };
  if (filters.flightId) args.p_flight_id = filters.flightId;
  if (filters.modelVersionId) args.p_model_version_id = filters.modelVersionId;
  if (filters.dateFrom) args.p_date_from = `${filters.dateFrom}T00:00:00.000Z`;
  if (filters.dateTo) args.p_date_to = `${filters.dateTo}T23:59:59.999Z`;
  if (filters.validationStatus) args.p_validation_status = filters.validationStatus;
  if (filters.confidenceMin !== undefined) args.p_confidence_min = filters.confidenceMin;
  if (filters.confidenceMax !== undefined) args.p_confidence_max = filters.confidenceMax;

  const { data, error } = await supabase.rpc(RPC_BY_KIND[kind], args);
  if (error) throw error;
  return data as AnalysisPayload;
}
