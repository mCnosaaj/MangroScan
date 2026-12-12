import type { FeatureCollection } from "geojson";
import { operationsApi } from "../api/operations";
import { surveyPlanningApi } from "../api/surveyPlanning";
import { resultsApi, type GrowthModelResource, type TreeObservationResource } from "../api/results";
import { aiApi } from "../api/ai";
import { mediaApi, type SensorDatasetDetailResource } from "../api/media";
import { platformApi } from "../api/platform";
import { validationApi } from "../api/validation";
import { queryClient } from "../lib/queryClient";
import { queryKeys, STALE_TIME } from "../lib/queryKeys";

const num = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const hasValidWgsGeometry = (geom: unknown): boolean => {
  if (!geom || typeof geom !== "object") return false;
  const g = geom as { type?: string; coordinates?: unknown; geometries?: unknown[] };
  if (!g.type) return false;
  if (g.type === "GeometryCollection") {
    return Array.isArray(g.geometries) && g.geometries.some((child) => hasValidWgsGeometry(child));
  }
  if (!Array.isArray(g.coordinates) || g.coordinates.length === 0) return false;
  if (g.type === "Point") {
    const lng = Number(g.coordinates[0]);
    const lat = Number(g.coordinates[1]);
    return g.coordinates.length >= 2 && Number.isFinite(lat) && Number.isFinite(lng) && !(Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001);
  }
  return true;
};

export type AvailabilityStatusCode =
  | "no_lidar_dataset"
  | "awaiting_processing"
  | "processing_in_progress"
  | "processing_failed"
  | "measurements_available"
  | "partial_measurements"
  | "species_identification_required"
  | "growth_model_unavailable"
  | "validation_pending"
  | "validated_available";

export interface AnalysisScientificState {
  has_drone_lidar: boolean;
  spatial_datasets: SensorDatasetDetailResource[];
  growth_models: GrowthModelResource[];
  total_segmented_trees: number;
  measured_height_trees: number;
  unmeasured_height_trees: number;
  measured_age_trees: number;
  unidentified_species_trees: number;
  provisional_species_trees: number;
  missing_model_trees: number;
  validated_trees: number;
  availability_code: AvailabilityStatusCode;
}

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
  speciesFilter?: string;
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
  conf_threshold?: number;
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
  source_file_type: string | null;
  source_dataset_id: string | null;
  source_product_id: string | null;
  confidence: number | null;
  validation_status: string;
  ai_category?: string | null;
  ai_confidence?: number | null;
  requires_manual_verification?: boolean;
  verification_label?: string | null;
  verified_by_name?: string | null;
  verified_at?: string | null;
  rejection_reason?: string | null;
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
  available_species: Array<{ id: string; label: string }>;
  total_count: number;
  page: number;
  page_size: number;
  missing_reasons: string[];
  scientific_state?: AnalysisScientificState;
}

export async function getResearcherAnalysisScopes(): Promise<ResearcherAnalysisScope> {
  return queryClient.fetchQuery({
    queryKey: ["analysis-scopes"],
    staleTime: STALE_TIME.REFERENCE,
    queryFn: async () => {
      const [sitesResult, missionsResult, modelsResult] = await Promise.allSettled([
        queryClient.fetchQuery({
          queryKey: queryKeys.sites.list({ per_page: 100 }),
          queryFn: () => surveyPlanningApi.listSites({ per_page: 100 }),
          staleTime: STALE_TIME.STATIC,
        }),
        queryClient.fetchQuery({
          queryKey: queryKeys.missions.list({ per_page: 100 }),
          queryFn: () => operationsApi.listMissions({ per_page: 100 }),
          staleTime: STALE_TIME.REFERENCE,
        }),
        queryClient.fetchQuery({
          queryKey: queryKeys.aiModels.list({}),
          queryFn: () => aiApi.listModels(),
          staleTime: STALE_TIME.REFERENCE,
        }),
      ]);

      const sites = sitesResult.status === "fulfilled" ? sitesResult.value : [];
      const missions = missionsResult.status === "fulfilled" ? missionsResult.value : [];
      const models = modelsResult.status === "fulfilled" ? modelsResult.value : [];

      const siteNames = new Map(sites.map((site) => [site.site_id, site.site_name]));
      const modelDetails = (
        await Promise.allSettled(
          models.map((model) =>
            queryClient.fetchQuery({
              queryKey: queryKeys.aiModels.detail(model.model_id),
              queryFn: () => aiApi.getModel(model.model_id),
              staleTime: STALE_TIME.REFERENCE,
            }),
          ),
        )
      )
        .filter((res): res is PromiseFulfilledResult<Awaited<ReturnType<typeof aiApi.getModel>>> => res.status === "fulfilled")
        .map((res) => res.value);

      const modelVersions = modelDetails.flatMap(({ model, versions }) =>
        versions.map((version) => ({
          model_version_id: version.model_version_id,
          version_label: version.version_label,
          model_name: model.model_name,
          task_type: model.model_type,
        })),
      );

      const scopedMissions = await Promise.all(
        missions.map(async (mission) => {
          const [flightsResult, treesResult] = await Promise.allSettled([
            queryClient.fetchQuery({
              queryKey: queryKeys.missions.flights(mission.mission_id),
              queryFn: () => operationsApi.listFlights(mission.mission_id, { per_page: 100 }),
              staleTime: STALE_TIME.REFERENCE,
            }),
            queryClient.fetchQuery({
              queryKey: ["analysis-scope-trees", mission.mission_id],
              queryFn: () => resultsApi.listTrees({
                mission_id: mission.mission_id,
                include: "height_estimations,age_estimations",
                per_page: 100,
              }),
              staleTime: STALE_TIME.REFERENCE,
            }),
          ]);
          const flights = flightsResult.status === "fulfilled" ? flightsResult.value : [];
          const trees = treesResult.status === "fulfilled" ? treesResult.value : [];

          const activeTrees = trees.filter((tree) => tree.validation_status !== "rejected");
          return {
            site_id: mission.site_id,
            site_name: siteNames.get(mission.site_id) ?? "Unknown site",
            mission_id: mission.mission_id,
            mission_code: mission.mission_code,
            mission_title: mission.mission_title,
            mission_status: mission.status,
            planned_start: mission.planned_start_at ?? "",
            coverage_target_ha: mission.coverage_target_hectares ?? null,
            coverage_completed_ha: Number(mission.coverage_completed_hectares ?? 0),
            result_counts: {
              tree_detection: activeTrees.length,
              species_classification: activeTrees.filter((tree) => tree.final_species_id || tree.ai_category).length,
              canopy_height: activeTrees.filter((tree) => tree.final_height_meters != null || (tree.height_estimations?.length ?? 0) > 0).length,
              age_approximation: activeTrees.filter(
                (tree) => tree.final_estimated_age_years != null
                  || (tree.age_estimations?.length ?? 0) > 0
                  || Boolean((tree.bounding_box as Record<string, unknown> | null)?.source === "e57_spatial_pipeline"),
              ).length,
            },
            flights: flights.map((flight) => ({
              flight_session_id: flight.flight_session_id,
              flight_code: flight.flight_code,
              status: flight.status,
              review_status: flight.status,
              started_at: flight.started_at ?? null,
            })),
            model_versions: modelVersions,
          };
        }),
      );

      return {
        sites: sites.map((site) => ({
          site_id: site.site_id,
          site_code: site.site_code,
          site_name: site.site_name,
          status: site.status,
          mission_count: missions.filter((mission) => mission.site_id === site.site_id).length,
        })),
        missions: scopedMissions,
      };
    },
  });
}

export async function invalidateAnalysisCache(missionId?: string): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["analysis-scopes"] }),
    queryClient.invalidateQueries({ queryKey: ["analysis-payload"] }),
    queryClient.invalidateQueries({ queryKey: ["analysis-trees"] }),
    queryClient.invalidateQueries({ queryKey: ["analysis-tree-geojson"] }),
    queryClient.invalidateQueries({ queryKey: ["analysis-scope-trees"] }),
    queryClient.invalidateQueries({ queryKey: ["analysis-tree-species"] }),
    queryClient.invalidateQueries({ queryKey: ["analysis-tree-height"] }),
    queryClient.invalidateQueries({ queryKey: ["analysis-tree-age"] }),
    ...(missionId ? [
      queryClient.invalidateQueries({ queryKey: queryKeys.missions.detail(missionId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.missions.flights(missionId) }),
      queryClient.invalidateQueries({ queryKey: ["mission-jobs", missionId] }),
    ] : []),
  ]);
}

export async function getAnalysisPayload(
  kind: AnalysisKind,
  filters: AnalysisFilters,
  options: { canListJobs?: boolean; canReadMedia?: boolean } = {},
): Promise<AnalysisPayload> {
  return queryClient.fetchQuery({
    queryKey: ["analysis-payload", kind, filters, Boolean(options.canListJobs), options.canReadMedia !== false],
    staleTime: STALE_TIME.REFERENCE,
    queryFn: async () => buildAnalysisPayload(kind, filters, options),
  });
}

async function buildAnalysisPayload(
  kind: AnalysisKind,
  filters: AnalysisFilters,
  options: { canListJobs?: boolean; canReadMedia?: boolean } = {},
): Promise<AnalysisPayload> {
  const missionDetail = await queryClient.fetchQuery({
    queryKey: queryKeys.missions.detail(filters.missionId),
    queryFn: () => operationsApi.getMission(filters.missionId),
    staleTime: STALE_TIME.REFERENCE,
  });
  const mission = missionDetail.mission;
  const [siteDetailResult, flightsResult, rawTreesResult, treeMapResult, boundariesResult, jobsResult, scopesResult, runtimeSettingsResult, datasetsResult, growthModelsResult] = await Promise.allSettled([
    queryClient.fetchQuery({
      queryKey: queryKeys.sites.detail(mission.site_id),
      queryFn: () => surveyPlanningApi.getSite(mission.site_id),
      staleTime: STALE_TIME.REFERENCE,
    }),
    queryClient.fetchQuery({
      queryKey: queryKeys.missions.flights(mission.mission_id),
      queryFn: () => operationsApi.listFlights(mission.mission_id, { per_page: 100 }),
      staleTime: STALE_TIME.REFERENCE,
    }),
    queryClient.fetchQuery({
      queryKey: ["analysis-trees", kind, mission.mission_id, filters.flightId ?? "", filters.validationStatus ?? "", filters.confidenceMin ?? ""],
      queryFn: () => {
        const extraRelation =
          kind === "species-classification"
            ? ",species_predictions"
            : kind === "canopy-height"
              ? ",height_estimations"
              : kind === "age-approximation"
                ? ",age_estimations,height_estimations"
                : "";
        return resultsApi.listTrees({
          mission_id: mission.mission_id,
          ...(filters.flightId ? { flight_id: filters.flightId } : {}),
          ...(filters.validationStatus && ["unvalidated", "validated", "corrected", "rejected"].includes(filters.validationStatus) ? { validation_status: filters.validationStatus } : {}),
          ...(filters.confidenceMin !== undefined ? { min_confidence: filters.confidenceMin } : {}),
          include: `source_media,model_run,final_species,verifier${extraRelation}`,
          per_page: 100,
        });
      },
      staleTime: STALE_TIME.REFERENCE,
    }),
    queryClient.fetchQuery({
      queryKey: ["analysis-tree-geojson", mission.mission_id],
      queryFn: () => resultsApi.getTreeGeoJson(mission.mission_id),
      staleTime: STALE_TIME.REFERENCE,
    }),
    queryClient.fetchQuery({
      queryKey: ["site-boundaries", mission.site_id],
      queryFn: () => surveyPlanningApi.listBoundaries(mission.site_id),
      staleTime: STALE_TIME.REFERENCE,
    }),
    options.canListJobs
      ? queryClient.fetchQuery({
          queryKey: ["mission-jobs", mission.mission_id],
          queryFn: () => aiApi.listJobs({ mission_id: mission.mission_id, per_page: 100 }),
          staleTime: STALE_TIME.REFERENCE,
        })
      : Promise.resolve([]),
    queryClient.fetchQuery({
      queryKey: ["validation-scopes"],
      queryFn: () => validationApi.scopes().catch(() => null),
      staleTime: STALE_TIME.REFERENCE,
    }),
    queryClient.fetchQuery({
      queryKey: ["runtime-settings"],
      queryFn: () => platformApi.runtimeSettings().catch(() => ({
        conf_threshold: 0.65,
        retry_limit: 3,
        tolerance: 0.05,
        threshold_rule: "strict_less_than",
      })),
      staleTime: STALE_TIME.REFERENCE,
    }),
    options.canReadMedia !== false
      ? queryClient.fetchQuery({
          queryKey: ["mission-sensor-datasets", mission.mission_id],
          queryFn: () => mediaApi.listMissionSensorDatasets(mission.mission_id).catch(() => []),
          staleTime: STALE_TIME.FAST,
        })
      : Promise.resolve([]),
    queryClient.fetchQuery({
      queryKey: ["growth-models"],
      queryFn: () => resultsApi.listGrowthModels().catch(() => []),
      staleTime: STALE_TIME.REFERENCE,
    }),
  ]);
  const spatialDatasets = datasetsResult.status === "fulfilled" ? datasetsResult.value : [];
  const growthModels = growthModelsResult.status === "fulfilled" ? growthModelsResult.value : [];
  const growthModelMap = new Map(growthModels.map((item) => [item.growth_model_id, item]));
  const confThreshold = runtimeSettingsResult.status === "fulfilled"
    ? Number(runtimeSettingsResult.value.conf_threshold ?? 0.65)
    : 0.65;
  const site = siteDetailResult.status === "fulfilled" ? siteDetailResult.value.site : { site_id: mission.site_id, site_code: "SITE", site_name: "Survey Site" };
  const flights = flightsResult.status === "fulfilled" ? flightsResult.value : [];
  const rawTrees = rawTreesResult.status === "fulfilled" ? rawTreesResult.value : [];
  const treeMap = treeMapResult.status === "fulfilled" ? treeMapResult.value : ({ type: "FeatureCollection" as const, features: [] });
  const boundaries = boundariesResult.status === "fulfilled" ? boundariesResult.value : [];
  const jobs = jobsResult.status === "fulfilled" ? jobsResult.value : [];
  const validationScopes = scopesResult.status === "fulfilled" ? scopesResult.value : null;
  const speciesLookup = new Map<string, string>(
    (validationScopes?.species ?? []).map((item) => [item.species_id, item.scientific_name]),
  );
  const flightCodes = new Map(flights.map((flight) => [flight.flight_session_id, flight.flight_code]));

  const availableSpeciesMap = new Map<string, string>();
  let hasUnclassified = false;
  for (const tree of rawTrees) {
    if (tree.final_species_id) {
      availableSpeciesMap.set(
        tree.final_species_id,
        speciesLookup.get(tree.final_species_id) ?? tree.final_species_id,
      );
    } else {
      hasUnclassified = true;
    }
  }
  for (const sp of validationScopes?.species ?? []) {
    if (!availableSpeciesMap.has(sp.species_id)) {
      availableSpeciesMap.set(sp.species_id, sp.scientific_name);
    }
  }
  const available_species = [
    ...(hasUnclassified ? [{ id: "__unclassified__", label: "Unclassified" }] : []),
    ...[...availableSpeciesMap.entries()].map(([id, label]) => ({ id, label })),
  ];

  const trees = rawTrees.filter((tree) => {
    const created = new Date(tree.created_at ?? 0);
    const matchesConfidence = filters.confidenceMax === undefined || Number(tree.detection_confidence ?? 0) <= filters.confidenceMax;
    const matchesDateFrom = !filters.dateFrom || created >= new Date(`${filters.dateFrom}T00:00:00Z`);
    const matchesDateTo = !filters.dateTo || created <= new Date(`${filters.dateTo}T23:59:59Z`);
    const matchesSpecies = !filters.speciesFilter
      || (filters.speciesFilter === "__unclassified__"
        ? !tree.final_species_id
        : tree.final_species_id === filters.speciesFilter);
    return matchesConfidence && matchesDateFrom && matchesDateTo && matchesSpecies;
  });

  const treeById = new Map(trees.map((tree) => [tree.tree_observation_id, tree]));
  const filteredTreeFeatures = (treeMap.features ?? [])
    .filter((feat) => {
      if (!hasValidWgsGeometry(feat?.geometry)) return false;
      const id = String(feat.properties?.tree_observation_id ?? feat.id ?? "");
      return treeById.has(id);
    })
    .map((feat) => {
      const props = (feat.properties ?? {}) as Record<string, unknown>;
      const id = String(props.tree_observation_id ?? feat.id ?? "");
      const tree = treeById.get(id);
      const spId = typeof (tree?.final_species_id ?? props.final_species_id) === "string"
        ? String(tree?.final_species_id ?? props.final_species_id)
        : "";
      const resolvedSpecies = (spId && speciesLookup.get(spId))
        || (typeof props.species_name === "string" ? props.species_name : null)
        || (typeof tree?.ai_category === "string" ? tree.ai_category : null);
      return {
        ...feat,
        properties: {
          ...props,
          mission_id: mission.mission_id,
          mission_code: mission.mission_code,
          ...(resolvedSpecies ? { species: resolvedSpecies, species_name: resolvedSpecies } : {}),
          ...(tree?.ai_category ? { ai_category: tree.ai_category } : {}),
          ...(tree?.model_run_id ? { model_run_id: tree.model_run_id } : {}),
          ...(tree?.processing_job_id ? { processing_job_id: tree.processing_job_id } : {}),
          ...(tree?.validation_status ? { validation_status: tree.validation_status } : {}),
          ...(tree?.source_media_id ? { source_media_id: tree.source_media_id } : {}),
          ...(tree?.source_media?.file_name ? { source_file_name: tree.source_media.file_name } : {}),
          ...(tree?.source_media?.file_type ? { source_file_type: tree.source_media.file_type } : {}),
          ...(tree?.bounding_box ? { bounding_box: tree.bounding_box } : {}),
        },
      };
    });
  const filteredTreeMap: FeatureCollection = { type: "FeatureCollection", features: filteredTreeFeatures };

  const base = (tree: TreeObservationResource): Omit<AnalysisRecord, "result_id" | "confidence" | "result_label" | "numeric_value" | "species_name" | "rank_no" | "classification_basis" | "estimation_method" | "source_dataset_id" | "min_age_years" | "max_age_years" | "assumptions"> => ({
    tree_observation_id: tree.tree_observation_id, tree_code: tree.tree_code, site_id: site.site_id, site_code: site.site_code, site_name: site.site_name,
    mission_id: mission.mission_id, mission_code: mission.mission_code, mission_title: mission.mission_title, mission_status: mission.status,
    survey_date: mission.actual_start_at ?? mission.planned_start_at ?? "", coverage_target_ha: mission.coverage_target_hectares ?? null,
    coverage_completed_ha: Number(mission.coverage_completed_hectares ?? 0), flight_session_id: tree.flight_session_id ?? null,
    flight_code: tree.flight_session_id ? flightCodes.get(tree.flight_session_id) ?? tree.flight_session_id : null, flight_review_status: null,
    processing_job_id: tree.processing_job_id ?? null, model_run_id: tree.model_run_id ?? null, model_version_id: null, version_label: null, model_id: null, model_name: null,
    model_task_type: null, source_media_id: tree.source_media_id ?? null, source_file_name: tree.source_media?.file_name ?? null, source_file_type: tree.source_media?.file_type ?? null, source_product_id: null,
    validation_status: tree.validation_status,
    ai_category: tree.ai_category ?? null,
    ai_confidence: tree.ai_confidence ?? tree.detection_confidence ?? null,
    requires_manual_verification: tree.requires_manual_verification ?? ((tree.detection_confidence ?? 0) < confThreshold && tree.validation_status === "unvalidated"),
    verification_label: tree.verification_label ?? (
      tree.validation_status === "rejected"
        ? "Rejected"
        : ["validated", "corrected"].includes(tree.validation_status)
        ? "Manually verified"
        : (tree.detection_confidence ?? 0) < confThreshold
        ? "AI-generated - Low Threshold"
        : "AI-generated"
    ),
    verified_by_name: tree.verified_by_name ?? null,
    verified_at: tree.verified_at ?? null,
    rejection_reason: tree.rejection_reason ?? null,
    ground_truth_height_m: null, height_error_m: null, ground_truth_age_years: null, age_error_years: null,
    growth_model_name: null, location: hasValidWgsGeometry(tree.tree_location) ? (tree.tree_location as GeoJSON.Geometry) : { type: "GeometryCollection", geometries: [] }, crown_polygon: hasValidWgsGeometry(tree.crown_polygon) ? (tree.crown_polygon as GeoJSON.Geometry) : null,
    bounding_box: tree.bounding_box ?? null, created_at: tree.created_at ?? "",
  });
  const datasetMap = new Map(spatialDatasets.map((ds) => [ds.sensor_dataset_id, ds]));
  const groups = await Promise.all(trees.map(async (tree): Promise<AnalysisRecord[]> => {
    const bbox = (tree.bounding_box ?? {}) as Record<string, unknown>;
    const provisionalSpeciesName = typeof bbox.provisional_species_name === "string"
      ? bbox.provisional_species_name
      : (typeof (bbox.species_assignment as Record<string, unknown> | undefined)?.scientific_name === "string"
        ? String((bbox.species_assignment as Record<string, unknown>).scientific_name)
        : null);
    const resolvedSpName = tree.final_species_id
      ? (speciesLookup.get(tree.final_species_id) ?? tree.final_species_id)
      : (provisionalSpeciesName ?? null);
    const sourceDatasetName = tree.source_dataset_id ? (datasetMap.get(tree.source_dataset_id)?.file_name ?? null) : null;

    if (kind === "tree-detection") {
      return [{
        ...base(tree),
        source_file_name: tree.source_media?.file_name ?? sourceDatasetName,
        result_id: tree.tree_observation_id,
        confidence: num(tree.detection_confidence),
        result_label: resolvedSpName ?? "Tree detection",
        numeric_value: null,
        species_name: resolvedSpName,
        rank_no: null,
        classification_basis: null,
        estimation_method: null,
        source_dataset_id: tree.source_dataset_id ?? null,
        min_age_years: null,
        max_age_years: null,
        assumptions: null,
      }];
    }
    if (kind === "species-classification") {
      const speciesRows = Array.isArray(tree.species_predictions)
        ? tree.species_predictions
        : await queryClient.fetchQuery({
            queryKey: ["analysis-tree-species", tree.tree_observation_id],
            queryFn: () => resultsApi.getSpeciesResults(tree.tree_observation_id),
            staleTime: STALE_TIME.REFERENCE,
          });
      if (speciesRows.length > 0) {
        return speciesRows.map((result) => {
          const predictedName =
            result.predicted_species_name
            ?? (result.predicted_species_id ? speciesLookup.get(result.predicted_species_id) : null)
            ?? (result.classification_basis && typeof result.classification_basis.ai_category === "string"
              ? result.classification_basis.ai_category
              : null)
            ?? resolvedSpName
            ?? tree.ai_category
            ?? result.predicted_species_id
            ?? "Unclassified";
          return {
            ...base(tree),
            source_file_name: tree.source_media?.file_name ?? sourceDatasetName,
            model_run_id: result.model_run_id ?? tree.model_run_id ?? null,
            result_id: result.classification_result_id,
            confidence: num(result.confidence_score),
            result_label: predictedName,
            numeric_value: null,
            species_name: predictedName,
            rank_no: result.rank_no ?? null,
            classification_basis: result.classification_basis ?? null,
            estimation_method: null,
            source_dataset_id: tree.source_dataset_id ?? null,
            min_age_years: null,
            max_age_years: null,
            assumptions: null,
          };
        });
      }
      if (resolvedSpName || tree.ai_category) {
        return [{
          ...base(tree),
          source_file_name: tree.source_media?.file_name ?? sourceDatasetName,
          result_id: tree.tree_observation_id,
          confidence: num(tree.ai_confidence ?? tree.detection_confidence),
          result_label: resolvedSpName ?? tree.ai_category ?? "Unclassified",
          numeric_value: null,
          species_name: resolvedSpName ?? tree.ai_category ?? null,
          rank_no: 1,
          classification_basis: null,
          estimation_method: null,
          source_dataset_id: tree.source_dataset_id ?? null,
          min_age_years: null,
          max_age_years: null,
          assumptions: null,
        }];
      }
      return [];
    }
    if (kind === "canopy-height") {
      const heightRows = Array.isArray(tree.height_estimations)
        ? tree.height_estimations
        : await queryClient.fetchQuery({
            queryKey: ["analysis-tree-height", tree.tree_observation_id],
            queryFn: () => resultsApi.getHeightResults(tree.tree_observation_id),
            staleTime: STALE_TIME.REFERENCE,
          });
      if (heightRows.length > 0) {
        return heightRows.map((result) => {
          const val = num(result.height_meters);
          const heightStatus = typeof bbox.height_status === "string" ? bbox.height_status : null;
          return {
            ...base(tree),
            source_file_name: tree.source_media?.file_name ?? sourceDatasetName,
            result_id: result.height_estimation_id,
            confidence: num(result.height_confidence_score),
            result_label: `${val != null ? `${val.toFixed(2)} m` : "Height unavailable"} (${result.method ?? "lidar"}${heightStatus ? ` · ${heightStatus.replaceAll("_", " ")}` : ""})`,
            numeric_value: val,
            species_name: resolvedSpName,
            rank_no: null,
            classification_basis: null,
            estimation_method: result.method ?? null,
            source_dataset_id: result.source_dataset_id ?? tree.source_dataset_id ?? null,
            min_age_years: null,
            max_age_years: null,
            assumptions: result.measurement_notes ?? null,
          };
        });
      }
      if (bbox.source === "e57_spatial_pipeline") {
        return [{
          ...base(tree),
          source_file_name: sourceDatasetName,
          result_id: `${tree.tree_observation_id}-unmeasured`,
          confidence: null,
          result_label: "Height unavailable (occluded / missing vertical bounds)",
          numeric_value: null,
          species_name: resolvedSpName,
          rank_no: null,
          classification_basis: null,
          estimation_method: "lidar",
          source_dataset_id: tree.source_dataset_id ?? null,
          min_age_years: null,
          max_age_years: null,
          assumptions: "E57 scan endpoints were blocked by overlapping canopy or missing ground contact.",
        }];
      }
      return [];
    }
    const ageRows = Array.isArray(tree.age_estimations)
      ? tree.age_estimations
      : await queryClient.fetchQuery({
          queryKey: ["analysis-tree-age", tree.tree_observation_id],
          queryFn: () => resultsApi.getAgeResults(tree.tree_observation_id),
          staleTime: STALE_TIME.REFERENCE,
        });
    const availableAgeRows = bbox.source === "e57_spatial_pipeline" ? ageRows.filter((result) => {
      const model = result.growth_model_id ? growthModelMap.get(result.growth_model_id) : undefined;
      const age = num(result.estimated_age_years);
      const low = num(result.min_estimated_age_years);
      const high = num(result.max_estimated_age_years);
      return Boolean(result.is_final && model?.source_reference && age !== null && low !== null && high !== null
        && low >= 0 && low <= age && age <= high);
    }) : ageRows;
    if (availableAgeRows.length > 0) {
      return availableAgeRows.map((result) => {
        const val = num(result.estimated_age_years);
        const model = result.growth_model_id ? growthModelMap.get(result.growth_model_id) : undefined;
        return {
          ...base(tree),
          source_file_name: tree.source_media?.file_name ?? sourceDatasetName,
          result_id: result.age_estimation_id,
          confidence: num(result.confidence_score),
          result_label: `${val != null ? `~${val.toFixed(1)} yr` : "Unavailable"} (${result.is_final ? "Verified" : "Provisional approximation"})`,
          numeric_value: val,
          species_name: resolvedSpName,
          rank_no: null,
          classification_basis: null,
          estimation_method: model?.formula_type ?? "allometric_growth_model",
          source_dataset_id: tree.source_dataset_id ?? null,
          min_age_years: num(result.min_estimated_age_years),
          max_age_years: num(result.max_estimated_age_years),
          assumptions: result.assumptions ?? null,
          growth_model_name: model?.model_name ?? result.growth_model_id ?? null,
        };
      });
    }
    if (bbox.source === "e57_spatial_pipeline") {
      const scientificAge = (bbox.scientific_age ?? {}) as Record<string, unknown>;
      const reason = typeof scientificAge.reason === "string"
        ? scientificAge.reason
        : (!resolvedSpName
          ? "Species identification required before applying a species-specific growth equation."
          : "No validated local growth model or required measurement available.");
      return [{
        ...base(tree),
        source_file_name: sourceDatasetName,
        result_id: `${tree.tree_observation_id}-age-unavailable`,
        confidence: null,
        result_label: !resolvedSpName ? "Unavailable · Species identification required" : "Unavailable · Applicable model or DBH missing",
        numeric_value: null,
        species_name: resolvedSpName,
        rank_no: null,
        classification_basis: null,
        estimation_method: "unavailable",
        source_dataset_id: tree.source_dataset_id ?? null,
        min_age_years: null,
        max_age_years: null,
        assumptions: reason,
        growth_model_name: "Not applicable",
      }];
    }
    return [];
  }));
  const allRecords = groups.flat();
  const activeRecords = allRecords.filter((record) => record.validation_status !== "rejected");
  const activeTrees = trees.filter((tree) => tree.validation_status !== "rejected");
  const start = (filters.page - 1) * filters.pageSize;
  const records = allRecords.slice(start, start + filters.pageSize);
  const confidences = activeRecords.map((record) => record.confidence).filter((value): value is number => value != null && Number.isFinite(value));
  const values = activeRecords.map((record) => record.numeric_value).filter((value): value is number => value != null && Number.isFinite(value)).sort((a, b) => a - b);
  const series = (items: string[]) => [...new Set(items)].map((label) => ({ label, value: items.filter((item) => item === label).length }));
  const buildValueBands = (nums: number[]): AnalysisChartSeries[] => {
    if (!nums.length) return [];
    const bands = kind === "canopy-height"
      ? [
          { label: "0–2 m", test: (v: number) => v < 2 },
          { label: "2–4 m", test: (v: number) => v >= 2 && v < 4 },
          { label: "4–6 m", test: (v: number) => v >= 4 && v < 6 },
          { label: "6+ m", test: (v: number) => v >= 6 },
        ]
      : [
          { label: "0–5 yr", test: (v: number) => v < 5 },
          { label: "5–10 yr", test: (v: number) => v >= 5 && v < 10 },
          { label: "10–20 yr", test: (v: number) => v >= 10 && v < 20 },
          { label: "20+ yr", test: (v: number) => v >= 20 },
        ];
    return bands.map((band) => ({ label: band.label, value: nums.filter(band.test).length }));
  };
  const emptyCollection: FeatureCollection = { type: "FeatureCollection", features: [] };
  const pctThreshold = Math.round(confThreshold * 100);
  const validBoundaries = boundaries
    .filter((boundary) => hasValidWgsGeometry(boundary.boundary_geom))
    .map((boundary) => ({ type: "Feature" as const, geometry: boundary.boundary_geom, properties: { boundary_id: boundary.boundary_id, name: boundary.boundary_name, is_approximate: true } }));

  const measuredHeightCount = activeTrees.filter((t) => (t.height_estimations?.length ?? 0) > 0 || t.final_height_meters != null).length;
  const measuredAgeCount = activeTrees.filter((t) => (t.age_estimations?.length ?? 0) > 0 || t.final_estimated_age_years != null).length;
  const unidentifiedCount = activeTrees.filter((t) => {
    const b = (t.bounding_box ?? {}) as Record<string, unknown>;
    return !t.final_species_id && typeof b.provisional_species_name !== "string";
  }).length;
  const provisionalCount = activeTrees.filter((t) => {
    const b = (t.bounding_box ?? {}) as Record<string, unknown>;
    return !t.final_species_id && typeof b.provisional_species_name === "string";
  }).length;
  const validatedCount = activeTrees.filter((t) => ["validated", "corrected"].includes(t.validation_status)).length;
  const hasReadyDataset = spatialDatasets.some((d) => ["ready", "completed"].includes(d.processing_status ?? ""));
  const hasFailedDataset = spatialDatasets.some((d) => d.processing_status === "failed");
  const hasRunningDataset = spatialDatasets.some((d) =>
    ["validating", "extracting_scans", "generating_panoramas", "processing_point_cloud", "applying_segmentation", "calculating_measurements", "generating_analysis"].includes(d.processing_status ?? ""),
  );
  const hasQueuedDataset = spatialDatasets.some((d) => ["uploaded", "queued"].includes(d.processing_status ?? ""));

  let availability_code: AvailabilityStatusCode = "no_lidar_dataset";
  if (hasReadyDataset || measuredHeightCount > 0 || measuredAgeCount > 0) {
    if (kind === "age-approximation") {
      if (measuredAgeCount > 0) {
        availability_code = validatedCount > 0 ? "validated_available" : (unidentifiedCount > 0 ? "partial_measurements" : "measurements_available");
      } else if (unidentifiedCount > 0) {
        availability_code = "species_identification_required";
      } else {
        availability_code = "growth_model_unavailable";
      }
    } else if (measuredHeightCount > 0) {
      availability_code = validatedCount > 0
        ? "validated_available"
        : (measuredHeightCount < activeTrees.length ? "partial_measurements" : "validation_pending");
    } else {
      availability_code = "measurements_available";
    }
  } else if (hasRunningDataset) {
    availability_code = "processing_in_progress";
  } else if (hasQueuedDataset) {
    availability_code = "awaiting_processing";
  } else if (hasFailedDataset) {
    availability_code = "processing_failed";
  }

  return {
    kind,
    context: {
      site_id: site.site_id,
      site_code: site.site_code,
      site_name: site.site_name,
      mission_id: mission.mission_id,
      mission_code: mission.mission_code,
      mission_title: mission.mission_title,
      mission_status: mission.status,
      survey_date: mission.actual_start_at ?? mission.planned_start_at ?? "",
      coverage_target_ha: mission.coverage_target_hectares ?? null,
      coverage_completed_ha: Number(mission.coverage_completed_hectares ?? 0),
      flight_count: flights.length,
      approved_flights: flights.filter((flight) => flight.status === "completed").length,
      processing_complete: jobs.some((job) => job.job_status === "completed") || hasReadyDataset,
      validation_progress: { total: activeTrees.length, validated: activeTrees.filter((tree) => tree.validation_status !== "unvalidated").length },
      conf_threshold: confThreshold,
    },
    summary: {
      total: values.length || activeRecords.length,
      validated: activeRecords.filter((record) => record.validation_status !== "unvalidated").length,
      high_confidence: confidences.filter((value) => value >= .85).length,
      low_confidence: confidences.filter((value) => value < confThreshold).length,
      average: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null,
      median: values.length ? values[Math.floor(values.length / 2)] : null,
      minimum: values[0] ?? null,
      maximum: values.at(-1) ?? null,
    },
    charts: {
      confidence_distribution: [
        { label: "High (≥85%)", value: confidences.filter((value) => value >= .85).length },
        { label: `Medium (${pctThreshold}-84%)`, value: confidences.filter((value) => value >= confThreshold && value < .85).length },
        { label: `Low (<${pctThreshold}%)`, value: confidences.filter((value) => value < confThreshold).length },
      ],
      by_flight: series(activeRecords.map((record) => record.flight_code ?? "Mission-level")),
      by_plot: [],
      by_species: series(activeRecords.map((record) => record.species_name ?? "Unidentified")),
      validation: series(allRecords.map((record) => record.validation_status)),
      value_distribution: buildValueBands(values),
      trend: [],
      ground_truth_comparison: [],
    },
    layers: { site_boundary: { type: "FeatureCollection", features: validBoundaries }, mission_coverage: emptyCollection, flight_routes: emptyCollection, results: filteredTreeMap, validation_points: emptyCollection },
    records,
    available_species,
    total_count: allRecords.length,
    page: filters.page,
    page_size: filters.pageSize,
    missing_reasons: allRecords.length ? [] : ["processing_results_not_available"],
    scientific_state: {
      has_drone_lidar: false,
      spatial_datasets: spatialDatasets,
      growth_models: growthModels,
      total_segmented_trees: activeTrees.length,
      measured_height_trees: measuredHeightCount,
      unmeasured_height_trees: Math.max(0, activeTrees.length - measuredHeightCount),
      measured_age_trees: measuredAgeCount,
      unidentified_species_trees: unidentifiedCount,
      provisional_species_trees: provisionalCount,
      missing_model_trees: Math.max(0, activeTrees.length - measuredAgeCount - unidentifiedCount),
      validated_trees: validatedCount,
      availability_code,
    },
  };
}
