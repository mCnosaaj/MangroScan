import type { FeatureCollection, Geometry } from "geojson";
import { supabase } from "./supabaseClient";

export type ConfidenceResultType = "detection" | "species" | "height" | "age" | "count";
export type ConfidenceStatus =
  | "open"
  | "assigned"
  | "in_review"
  | "awaiting_field_validation"
  | "resolved"
  | "dismissed";
export type ValidationDecision = "matched" | "false_positive" | "false_negative" | "corrected";

export interface ValidationFlightScope {
  flight_session_id: string;
  flight_code: string;
  status: string;
  review_status: string;
}

export interface ValidationPlotScope {
  plot_id: string;
  plot_code: string;
  name: string;
}

export interface ValidationMissionScope {
  mission_id: string;
  mission_code: string;
  mission_title: string;
  mission_status: string;
  site_id: string;
  site_code: string;
  site_name: string;
  flights: ValidationFlightScope[];
  plots: ValidationPlotScope[];
}

export interface ValidationSessionSummary {
  validation_session_id: string;
  session_name: string;
  mission_id: string;
  mission_code: string;
  mission_title: string;
  site_name: string;
  flight_session_id: string | null;
  flight_code: string | null;
  plot_id: string | null;
  plot_code: string | null;
  status: string;
  validation_method: string;
  validation_date: string;
  assigned_to: string;
  assigned_name: string;
  created_at: string;
  ground_truth_count: number;
  match_count: number;
}

export interface ValidationSpecies {
  species_id: string;
  scientific_name: string;
  common_name: string;
}

export interface ValidationAssignee {
  user_id: string;
  full_name: string;
  email: string;
  role_code: string;
}

export interface ValidationScopes {
  missions: ValidationMissionScope[];
  sessions: ValidationSessionSummary[];
  species: ValidationSpecies[];
  assignees: ValidationAssignee[];
}

export interface ConfidenceReviewRecord {
  result_id: string;
  tree_observation_id: string | null;
  tree_code: string | null;
  result_type: ConfidenceResultType;
  confidence: number | null;
  severity: "critical" | "high" | "moderate";
  review_status: ConfidenceStatus;
  mission_id: string;
  mission_code: string;
  mission_title: string;
  site_id: string;
  site_name: string;
  flight_session_id: string | null;
  flight_code: string | null;
  processing_job_id: string | null;
  model_run_id: string | null;
  model_version_id: string | null;
  version_label: string | null;
  model_name: string | null;
  task_type: string | null;
  source_file_name: string | null;
  source_storage_path: string | null;
  ai_output: Record<string, unknown>;
  related_outputs: Record<string, unknown>;
  location: Geometry | null;
  crown_geometry: Geometry | null;
  bounding_box: Record<string, unknown> | null;
  flag_id: string | null;
  reason: string | null;
  review_note: string | null;
  dismissed_reason: string | null;
  assigned_to: string | null;
  assigned_name: string | null;
  validation_session_id: string | null;
}

export interface ConfidenceQueue {
  context: {
    mission_id: string;
    mission_code: string;
    mission_title: string;
    site_id: string;
    site_name: string;
    flight_session_id: string | null;
    flight_code: string | null;
  };
  summary: {
    total: number;
    critical: number;
    high: number;
    moderate: number;
    awaiting_field_validation: number;
    resolved: number;
  };
  groups: Array<{
    result_type: ConfidenceResultType;
    severity: string;
    review_status: string;
    count: number;
  }>;
  records: ConfidenceReviewRecord[];
  map: FeatureCollection;
  page: number;
  page_size: number;
  total_count: number;
}

export interface ValidationObservation {
  tree_observation_id: string;
  tree_code: string;
  detection_confidence: number;
  validation_status: string;
  longitude: number | null;
  latitude: number | null;
  location: Geometry;
  crown_geometry: Geometry | null;
  bounding_box: Record<string, unknown> | null;
  species_id: string | null;
  species: string | null;
  species_confidence: number | null;
  height_m: number | null;
  height_confidence: number | null;
  estimated_age_years: number | null;
  age_confidence: number | null;
  source_file_name: string | null;
  source_storage_path: string | null;
  match_state: ValidationDecision | null;
}

export interface GroundTruthRecord {
  ground_truth_id: string;
  validation_session_id: string;
  field_code: string;
  species_id: string | null;
  species: string | null;
  common_name: string | null;
  longitude: number;
  latitude: number;
  location: Geometry;
  height_m: number | null;
  crown_diameter_m: number | null;
  estimated_age_years: number | null;
  diameter_cm: number | null;
  health_status: string | null;
  photo_path: string | null;
  notes: string | null;
  is_tree: boolean | null;
  age_notes: string | null;
  recorded_at: string;
}

export interface ValidationMatch {
  validation_match_id: string;
  validation_session_id: string;
  ground_truth_id: string | null;
  tree_observation_id: string | null;
  field_code: string | null;
  tree_code: string | null;
  decision: ValidationDecision;
  distance_error_m: number | null;
  height_error_m: number | null;
  age_error_years: number | null;
  species_correct: boolean | null;
  accepted_species_id: string | null;
  accepted_species: string | null;
  accepted_height_m: number | null;
  accepted_age_years: number | null;
  accepted_is_tree: boolean | null;
  original_prediction: Record<string, unknown>;
  validation_evidence: Record<string, unknown>;
  notes: string | null;
  matched_at: string;
}

export interface AccuracyMetric {
  metric_id: string;
  validation_session_id: string;
  metric_code: string;
  metric_value: number;
  sample_size: number;
  computed_at: string;
}

export interface ValidationWorkspace {
  context: {
    validation_session_id: string;
    session_name: string;
    status: string;
    validation_method: string;
    validation_date: string;
    assigned_to: string;
    assigned_name: string;
    notes: string | null;
    site_id: string;
    site_code: string;
    site_name: string;
    mission_id: string;
    mission_code: string;
    mission_title: string;
    flight_session_id: string | null;
    flight_code: string | null;
    plot_id: string | null;
    plot_code: string | null;
  };
  observations: ValidationObservation[];
  ground_truth_records: GroundTruthRecord[];
  matches: ValidationMatch[];
  metrics: AccuracyMetric[];
  layers: {
    site_boundary: FeatureCollection;
    plot: FeatureCollection;
    ai_observations: FeatureCollection;
    ground_truth: FeatureCollection;
    match_lines: FeatureCollection;
    false_positives: FeatureCollection;
    false_negatives: FeatureCollection;
    corrections: FeatureCollection;
  };
}

async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}

export const validationWorkflowService = {
  scopes: () => call<ValidationScopes>("get_researcher_validation_scopes"),
  confidenceQueue: (filters: {
    missionId: string;
    flightId?: string;
    resultType?: string;
    status?: string;
    severity?: string;
    page?: number;
    pageSize?: number;
  }) => call<ConfidenceQueue>("get_confidence_review_queue", {
    p_mission_id: filters.missionId,
    p_flight_id: filters.flightId || undefined,
    p_result_type: filters.resultType || undefined,
    p_status: filters.status || undefined,
    p_severity: filters.severity || undefined,
    p_page: filters.page ?? 1,
    p_page_size: filters.pageSize ?? 25,
  }),
  saveConfidenceFlag: (payload: Record<string, unknown>) =>
    call<Record<string, unknown>>("upsert_confidence_review_flag", { p_payload: payload }),
  createSession: (payload: Record<string, unknown>) =>
    call<Record<string, unknown>>("create_researcher_validation_session", { p_payload: payload }),
  workspace: (sessionId: string) =>
    call<ValidationWorkspace>("get_validation_workspace", { p_validation_session_id: sessionId }),
  createGroundTruth: (payload: Record<string, unknown>) =>
    call<GroundTruthRecord>("create_researcher_ground_truth_record", { p_payload: payload }),
  saveDecision: (payload: Record<string, unknown>) =>
    call<ValidationMatch>("save_researcher_validation_decision", { p_payload: payload }),
  computeMatchErrors: (matchId: string) =>
    call<ValidationMatch>("compute_validation_match_errors", { p_validation_match_id: matchId }),
  recomputeAccuracy: (sessionId: string) =>
    call<AccuracyMetric[]>("recompute_validation_accuracy", { p_validation_session_id: sessionId }),
  completeTask: async (sessionId: string, notes: string) => {
    const { data, error } = await supabase.from("validation_sessions")
      .select("revision")
      .eq("validation_session_id", sessionId)
      .single();
    if (error) throw error;
    return call<Record<string, unknown>>("complete_validation_task", {
      p_validation_session: sessionId,
      p_notes: notes,
      p_expected_revision: data.revision,
    });
  },
};
