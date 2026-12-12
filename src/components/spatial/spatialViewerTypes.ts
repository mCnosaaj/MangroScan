export interface SpatialCubemapPaths {
  f: string;
  r: string;
  b: string;
  l: string;
  u: string;
  d: string;
}

export interface SpatialNearbyScene {
  scene_id: string;
  distance_m: number;
}

export interface SpatialScene {
  scene_id: string;
  scan_index: number;
  scan_name: string;
  translation_m?: [number, number, number] | null;
  cubemap: SpatialCubemapPaths;
  nearby_scenes?: SpatialNearbyScene[];
}

export interface SpatialPointCloudManifest {
  asset: string;
  point_count: number;
  source_point_count?: number;
  valid_finite_point_count?: number;
  sampling_stride?: number;
  bounds_min_m?: [number, number, number];
  bounds_max_m?: [number, number, number];
  bounds_m?: [[number, number, number], [number, number, number]];
  vertical_axis?: string;
  vertical_axis_index?: number;
  vertical_direction_sign?: number;
  coordinate_frame?: string;
  legacy_vertical_direction_corrected?: boolean;
}

export interface SpatialSceneObservation {
  tree_id: string;
  color: string;
  face: "f" | "r" | "b" | "l" | "u" | "d";
  size_px: [number, number];
  anchor_px: [number, number];
  runs: Array<[number, number, number]>;
  confidence: {
    mode: string;
    visible_support: number;
  };
}

export interface SpatialSceneObservationsResponse {
  scene_id: string;
  observations: SpatialSceneObservation[];
  insufficient?: unknown[];
  method?: {
    depth_cell_px?: number;
    [key: string]: unknown;
  };
}

export interface SpatialTreeInstancePreview {
  tree_id: string;
  color: string;
  preview_point_indices: number[];
  full_resolution_point_count?: number;
  ambiguous_with?: string[];
}

export interface SpatialTreeInstancesPreviewResponse {
  sampling_stride: number;
  instances: SpatialTreeInstancePreview[];
}

export interface SpatialHeightMeasurement {
  value_m: number | null;
  unit?: string;
  status: string;
  method?: string;
  reason?: string;
  vertical_direction_sign?: number;
  observed_segment_vertical_span_m?: number;
  base_endpoint_m?: [number, number, number];
  top_endpoint_m?: [number, number, number];
  endpoint_methods?: {
    base?: string;
    top?: string;
  };
  quality_flags?: string[];
}

export interface SpatialDiameterMeasurement {
  value_m: number | null;
  unit?: string;
  status: string;
  method?: string;
  reason?: string;
  center_m?: [number, number, number];
  radius_m?: number;
  measurement_height_above_local_base_m?: number;
  section_source_rows?: unknown[];
  diagnostics?: {
    angular_coverage_deg: number;
    rms_residual_m: number;
  };
}

export interface SpatialPresentationAge {
  value_years: number | null;
  reason?: string;
  status?: string;
  source_label: string;
  source_url: string;
  benchmark_height_m_per_year: number;
  benchmark_diameter_cm_per_year: number;
  outside_reference_age_range?: boolean;
  measurement_inputs: {
    height_lower_bound?: {
      value_m: number;
      growth_years: number;
    };
    horizontal_trunk_diameter?: {
      value_cm: number;
      section_height_m: number;
      growth_years: number;
    };
  };
}

export interface SpatialScientificAge {
  value_years: number | null;
  status?: string;
  reason?: string;
  growth_model_source?: {
    publication_title: string;
    publication_year: number | string;
    source_url: string;
  };
}

export interface SpatialTreeRecord {
  tree_id: string;
  lifecycle_status?: string;
  validation_status?: string;
  display_color?: string;
  point_count: number;
  associated_scan_stations?: number[];
  measured_bounds_m?: [[number, number, number], [number, number, number]];
  membership?: Record<string, unknown> | null;
  selection?: {
    bounds_min_m?: [number, number, number];
    bounds_max_m?: [number, number, number];
    scan_indices?: number[];
    image_prompt?: {
      scan_index?: number;
    };
  };
  species?: {
    scientific_name?: string | null;
    name?: string | null;
    common_name?: string | null;
    identification_status?: string | null;
    status?: string | null;
    qualitative_confidence?: string | null;
    identification_method?: string | null;
    verification_status?: string | null;
    visual_evidence?: string[];
  };
  measurements?: {
    height?: SpatialHeightMeasurement;
    trunk_diameter?: SpatialDiameterMeasurement;
  };
  presentation_age?: SpatialPresentationAge;
  age?: SpatialScientificAge;
}

export interface SpatialProfileSummary {
  available: boolean;
  matched: boolean;
  profile_id: string | null;
  profile_name?: string | null;
  segmentation_method?: string;
  species_assignment_nature?: string;
  age_methodology?: string | null;
  reason?: string;
}

export interface SpatialNumericSummary {
  count: number;
  min: number | null;
  max: number | null;
  mean: number | null;
}

export interface SpatialSpeciesDistributionItem {
  species: string;
  count: number;
  is_identified: boolean;
  assignment_nature: string;
}

export interface SpatialDatasetAnalysis {
  schema_version: string;
  dataset_id: string;
  generated_at: string;
  source?: {
    sha256?: string;
    size_bytes?: number;
    original_filename?: string;
  };
  profile: SpatialProfileSummary;
  validation?: Record<string, unknown>;
  provenance_disclosures?: {
    segmentation_type?: string;
    species_assignments?: string;
    biometric_measurements?: string;
    age_approximations?: string;
  };
  dataset_analysis: {
    scan_count: number;
    recorded_point_count: number;
    valid_finite_point_count: number;
    renderable_point_count: number;
    sampling_stride?: number | null;
    scene_count: number;
    bounds_m?: [[number, number, number], [number, number, number]] | null;
    dimensions_m?: {
      width_x_m: number;
      depth_y_m: number;
      height_z_m: number;
    } | null;
    coordinate_frame?: string | null;
    vertical_axis?: string | null;
    vertical_direction_sign?: number | null;
    scan_positions?: Array<{
      scan_index: number;
      scan_name?: string | null;
      point_count: number;
      valid_finite_points?: number;
      translation_m?: [number, number, number] | null;
    }>;
    available_artifacts?: string[];
    total_tree_records: number;
    active_tree_count: number;
    verified_tree_count: number;
    measured_height_count: number;
    measured_diameter_count: number;
    demo_age_available_count: number;
    scientific_age_available_count: number;
    species_distribution: SpatialSpeciesDistributionItem[];
    aggregate_statistics: {
      height_m: SpatialNumericSummary;
      trunk_diameter_m: SpatialNumericSummary;
      demo_age_years: SpatialNumericSummary;
      scientific_age_years: SpatialNumericSummary;
    };
    growth_models_registered?: string[];
  };
  trees: SpatialTreeRecord[];
}

export interface SpatialManifestResponse {
  dataset: string | { dataset_id?: string; [key: string]: unknown };
  processing_status: string;
  validation?: Record<string, unknown>;
  point_cloud?: SpatialPointCloudManifest;
  scans?: Array<Record<string, unknown>>;
  scenes?: SpatialScene[];
}

