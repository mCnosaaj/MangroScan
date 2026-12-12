import type { FeatureCollection, Geometry } from "geojson";
import type { ApiClient, ApiQuery } from "./client";

interface Envelope<T> { data: T; meta?: Record<string, unknown> }

export interface TreeObservationResource {
  tree_observation_id: string;
  tree_entity_id?: string | null;
  mission_id: string;
  flight_session_id?: string | null;
  model_run_id?: string | null;
  source_media_id?: string | null;
  source_dataset_id?: string | null;
  tree_code: string;
  tree_location?: Geometry | null;
  crown_polygon?: Geometry | null;
  bounding_box?: Record<string, unknown> | null;
  detection_confidence?: number | null;
  ai_category?: string | null;
  ai_confidence?: number | null;
  requires_manual_verification?: boolean;
  verification_label?: string | null;
  verified_by?: string | null;
  verified_by_name?: string | null;
  verified_at?: string | null;
  rejection_reason?: string | null;
  final_species_id?: string | null;
  final_species_name?: string | null;
  source_image_filename?: string | null;
  region_coordinates?: Record<string, unknown> | null;
  final_height_meters?: number | null;
  final_estimated_age_years?: number | null;
  validation_status: "unvalidated" | "validated" | "corrected" | "rejected";
  source_media?: {
    media_asset_id?: string;
    file_name?: string;
    file_type?: "image" | "video";
    mime_type?: string;
    quality_status?: string;
    metadata?: Record<string, unknown> | null;
  } | null;
  species_predictions?: SpeciesResultResource[];
  height_estimations?: HeightResultResource[];
  age_estimations?: AgeResultResource[];
  processing_job_id?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface SpeciesResultResource { classification_result_id: string; tree_observation_id: string; model_run_id?: string | null; predicted_species_id?: string | null; predicted_species_name?: string | null; predicted_common_name?: string | null; confidence_score?: number | null; rank_no?: number | null; classification_basis?: Record<string, unknown> | null; is_final?: boolean; created_at?: string }
export interface HeightResultResource { height_estimation_id: string; tree_observation_id: string; model_run_id?: string | null; method?: string | null; height_meters?: number | null; height_confidence_score?: number | null; source_dataset_id?: string | null; measurement_notes?: string | null; is_final?: boolean; created_at?: string }
export interface AgeResultResource { age_estimation_id: string; tree_observation_id: string; growth_model_id?: string | null; height_estimation_id?: string | null; estimated_age_years?: number | null; min_estimated_age_years?: number | null; max_estimated_age_years?: number | null; confidence_score?: number | null; assumptions?: string | null; is_final?: boolean; created_at?: string }
export interface GrowthModelResource { growth_model_id: string; species_id: string; scientific_name?: string | null; common_name?: string | null; model_name: string; formula_type: string; formula_expression: string; min_height_meters?: string | number | null; max_height_meters?: string | number | null; source_reference: string; confidence_notes?: string | null; is_active: boolean }
export interface TreeCountResource { tree_count_summary_id: string; mission_id: string; site_id: string; species_id?: string | null; model_run_id?: string | null; total_detected_trees: number; validated_tree_count: number; estimated_density_per_hectare?: number | null; count_confidence_score?: number | null; created_at?: string; updated_at?: string }
export interface LayerResource { layer_id: string; mission_id: string; layer_name: string; layer_type: "tree_points" | "species_map" | "canopy_height" | "orthomosaic"; style_config?: Record<string, unknown> | unknown[] | null; is_visible_default: boolean; created_by?: string | null; created_at?: string; updated_at?: string }
export interface LayerBuildInput { layer_types: LayerResource["layer_type"][]; parameters?: Record<string, unknown> }
export interface LayerBuildJobResource { job_id: string }
export interface TreeDetailResource { tree: TreeObservationResource; species_predictions: SpeciesResultResource[]; height_estimations: HeightResultResource[]; age_estimations: AgeResultResource[]; source_media: Record<string, unknown> | null; model_run: Record<string, unknown> | null }

export function createResultsApi(client: ApiClient) {
  const unwrap = async <T,>(request: Promise<Envelope<T>>) => (await request).data;
  return {
    listTrees: (query: ApiQuery = {}) => unwrap(client.request<Envelope<TreeObservationResource[]>>("/tree-observations", { query })),
    getTree: (id: string) => unwrap(client.request<Envelope<TreeDetailResource>>(`/tree-observations/${id}`)),
    getTreeGeoJson: (missionId: string, query: ApiQuery = {}) => client.request<FeatureCollection>(`/missions/${missionId}/trees.geojson`, { query }),
    getTreeCounts: (missionId: string, query: ApiQuery = {}) => unwrap(client.request<Envelope<TreeCountResource[]>>(`/missions/${missionId}/tree-counts`, { query })),
    getSpeciesResults: (treeId: string) => unwrap(client.request<Envelope<SpeciesResultResource[]>>(`/tree-observations/${treeId}/species`, { query: { include: "predicted_species" } })),
    getHeightResults: (treeId: string) => unwrap(client.request<Envelope<HeightResultResource[]>>(`/tree-observations/${treeId}/heights`)),
    getAgeResults: (treeId: string) => unwrap(client.request<Envelope<AgeResultResource[]>>(`/tree-observations/${treeId}/ages`)),
    listGrowthModels: () => unwrap(client.request<Envelope<GrowthModelResource[]>>("/growth-models")),
    listLayers: (missionId: string, query: ApiQuery = {}) => unwrap(client.request<Envelope<LayerResource[]>>(`/missions/${missionId}/layers`, { query })),
    buildLayers: (missionId: string, body: LayerBuildInput) => unwrap(client.request<Envelope<LayerBuildJobResource>>(`/missions/${missionId}/layers/build`, { method: "POST", body })),
  };
}
