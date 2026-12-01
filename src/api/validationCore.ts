import type { FeatureCollection, Geometry, Point } from "geojson";
import type { ApiClient, ApiQuery } from "./client";
import type { LayerResource, TreeObservationResource } from "./resultsCore";

interface Envelope<T> { data: T; meta?: Record<string, unknown> }
export interface ConfidenceReviewResponse<T> {
  data: T[];
  summary?: Record<string, number>;
  groups?: Array<Record<string, unknown>>;
  map?: FeatureCollection;
  meta?: Record<string, unknown>;
}

export interface ValidationSessionResource {
  validation_session_id: string;
  mission_id: string;
  site_id: string;
  plot_id: string | null;
  validated_by: string;
  validation_date: string;
  method: "ground_survey" | "expert_review" | "sample_plot";
  status: "open" | "completed";
  notes: string | null;
  completed_at: string | null;
  completed_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ValidationScopesResource {
  missions: Array<{ mission_id: string; mission_code: string; mission_title: string; status: string; site: { site_id: string; site_code: string; site_name: string }; plots: Array<{ plot_id: string; plot_code: string; plot_name: string }> }>;
  species: Array<{ species_id: string; scientific_name: string; common_name: string | null; local_name: string | null }>;
  assignees: Array<{ user_id: string; display_name: string; position_title: string | null }>;
  sessions: ValidationSessionResource[];
}

export interface GroundTruthResource {
  ground_truth_id: string; validation_session_id: string; field_code: string | null; species_id: string | null; ground_location: Point;
  measured_height_meters: string | null; estimated_age_years: string | null; diameter_cm: string | null; crown_diameter_m: string | null;
  health_status: string; is_tree: boolean; remarks: string | null; created_at: string;
}

export interface ValidationMatchResource {
  validation_match_id: string; validation_session_id: string; ground_truth_id: string | null; tree_observation_id: string | null;
  match_status: "matched" | "corrected" | "false_positive" | "false_negative"; accepted_species_id: string | null;
  accepted_height_m: string | null; accepted_age_years: string | null; corrected_geometry: Geometry | null; notes: string | null;
  validation_evidence: Record<string, unknown>; distance_error_meters: string | null; species_correct: boolean | null;
  height_error_meters: string | null; age_error_years: string | null; validated_by: string; validated_at: string;
}

export interface AccuracyMetricResource {
  accuracy_metric_id: string; validation_session_id: string; mission_id: string; model_version_id: string | null;
  metric_type: string; metric_value: string; sample_size: number; computed_at: string; notes: string | null;
}

export interface ValidationWorkspaceResource {
  context: {
    session: ValidationSessionResource;
    mission: { mission_id: string; mission_code: string; mission_title: string; status: string };
    site: { site_id: string; site_code: string; site_name: string };
    plot: { plot_id: string; plot_code: string; plot_name: string } | null;
    validator: { user_id: string; display_name: string; position_title: string | null };
  };
  observations: TreeObservationResource[];
  ground_truth_records: GroundTruthResource[];
  matches: ValidationMatchResource[];
  metrics: AccuracyMetricResource[];
  layers: LayerResource[];
}

export interface CreateValidationSessionInput { mission_id: string; site_id: string; plot_id?: string | null; validated_by: string; validation_date: string; method: ValidationSessionResource["method"]; notes?: string | null }
export interface CreateGroundTruthInput { field_code?: string | null; species_id?: string | null; location: Point; height_m?: number | null; age_years?: number | null; diameter_cm?: number | null; crown_diameter_m?: number | null; health_status: string; is_tree: boolean; photo_path?: string | null; notes?: string | null }
export interface CreateValidationDecisionInput { tree_observation_id?: string | null; ground_truth_id?: string | null; decision: ValidationMatchResource["match_status"]; accepted_species_id?: string | null; accepted_height_m?: number | null; accepted_age_years?: number | null; corrected_geometry?: Geometry; notes?: string | null; rejection_reason?: string | null; validation_evidence?: Record<string, unknown> }

export function createValidationApi(client: ApiClient) {
  const unwrap = async <T,>(request: Promise<Envelope<T>>) => (await request).data;
  return {
    scopes: () => unwrap(client.request<Envelope<ValidationScopesResource>>("/validation/scopes")),
    listSessions: (query: ApiQuery = {}) => unwrap(client.request<Envelope<ValidationSessionResource[]>>("/validation-sessions", { query })),
    createSession: (body: CreateValidationSessionInput) => unwrap(client.request<Envelope<ValidationSessionResource>>("/validation-sessions", { method: "POST", body })),
    workspace: (id: string) => unwrap(client.request<Envelope<ValidationWorkspaceResource>>(`/validation-sessions/${id}`)),
    createGroundTruth: (id: string, body: CreateGroundTruthInput) => unwrap(client.request<Envelope<GroundTruthResource>>(`/validation-sessions/${id}/ground-truth`, { method: "POST", body })),
    createDecision: (id: string, body: CreateValidationDecisionInput) => unwrap(client.request<Envelope<ValidationMatchResource>>(`/validation-sessions/${id}/decisions`, { method: "POST", body })),
    recomputeAccuracy: (id: string) => unwrap(client.request<Envelope<AccuracyMetricResource[]>>(`/validation-sessions/${id}/accuracy/recompute`, { method: "POST" })),
    complete: (id: string, notes: string) => unwrap(client.request<Envelope<ValidationSessionResource>>(`/validation-sessions/${id}/complete`, { method: "POST", body: { notes } })),
    listConfidenceReview: <T,>(query: ApiQuery) => client.request<ConfidenceReviewResponse<T>>("/confidence-review", { query }),
    updateConfidenceReview: <T,>(resultId: string, body: { status: string; review_note?: string; assigned_to?: string | null; reason?: string; resolution_notes?: string }) =>
      unwrap(client.request<Envelope<T>>(`/confidence-review/${resultId}`, { method: "PUT", body })),
  };
}
