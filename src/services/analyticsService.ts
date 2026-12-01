import type { FeatureCollection } from "geojson";
import { operationsApi } from "../api/operations";
import { surveyPlanningApi } from "../api/surveyPlanning";
import { resultsApi, type TreeObservationResource } from "../api/results";
import { aiApi } from "../api/ai";
import { platformApi } from "../api/platform";
import { validationApi } from "../api/validation";
import { queryClient } from "../lib/queryClient";
import { queryKeys, STALE_TIME } from "../lib/queryKeys";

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
              queryFn: () => resultsApi.listTrees({ mission_id: mission.mission_id, per_page: 100 }),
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
              species_classification: activeTrees.filter((tree) => tree.final_species_id).length,
              canopy_height: activeTrees.filter((tree) => tree.final_height_meters != null).length,
              age_approximation: activeTrees.filter((tree) => tree.final_estimated_age_years != null).length,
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

export async function getAnalysisPayload(kind: AnalysisKind, filters: AnalysisFilters): Promise<AnalysisPayload> {
  return queryClient.fetchQuery({
    queryKey: ["analysis-payload", kind, filters],
    staleTime: STALE_TIME.REFERENCE,
    queryFn: async () => buildAnalysisPayload(kind, filters),
  });
}

async function buildAnalysisPayload(kind: AnalysisKind, filters: AnalysisFilters): Promise<AnalysisPayload> {
  const missionDetail = await queryClient.fetchQuery({
    queryKey: queryKeys.missions.detail(filters.missionId),
    queryFn: () => operationsApi.getMission(filters.missionId),
    staleTime: STALE_TIME.REFERENCE,
  });
  const mission = missionDetail.mission;
  const [siteDetailResult, flightsResult, rawTreesResult, treeMapResult, boundariesResult, jobsResult, scopesResult, runtimeSettingsResult] = await Promise.allSettled([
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
                ? ",age_estimations"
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
    queryClient.fetchQuery({
      queryKey: ["mission-jobs", mission.mission_id],
      queryFn: () => aiApi.listJobs({ mission_id: mission.mission_id, per_page: 100 }),
      staleTime: STALE_TIME.REFERENCE,
    }),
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
  ]);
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
    growth_model_name: null, location: tree.tree_location ?? { type: "GeometryCollection", geometries: [] }, crown_polygon: tree.crown_polygon ?? null,
    bounding_box: tree.bounding_box ?? null, created_at: tree.created_at ?? "",
  });
  const groups = await Promise.all(trees.map(async (tree): Promise<AnalysisRecord[]> => {
    const resolvedSpName = tree.final_species_id ? (speciesLookup.get(tree.final_species_id) ?? tree.final_species_id) : null;
    if (kind === "tree-detection") return [{ ...base(tree), result_id: tree.tree_observation_id, confidence: tree.detection_confidence ?? null, result_label: resolvedSpName ?? "Tree detection", numeric_value: null, species_name: resolvedSpName, rank_no: null, classification_basis: null, estimation_method: null, source_dataset_id: null, min_age_years: null, max_age_years: null, assumptions: null }];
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
            model_run_id: result.model_run_id ?? tree.model_run_id ?? null,
            result_id: result.classification_result_id,
            confidence: result.confidence_score ?? null,
            result_label: predictedName,
            numeric_value: null,
            species_name: predictedName,
            rank_no: result.rank_no ?? null,
            classification_basis: result.classification_basis ?? null,
            estimation_method: null,
            source_dataset_id: null,
            min_age_years: null,
            max_age_years: null,
            assumptions: null,
          };
        });
      }
      if (resolvedSpName || tree.ai_category) {
        return [{ ...base(tree), result_id: tree.tree_observation_id, confidence: tree.ai_confidence ?? tree.detection_confidence ?? null, result_label: resolvedSpName ?? tree.ai_category ?? "Unclassified", numeric_value: null, species_name: resolvedSpName ?? tree.ai_category ?? null, rank_no: 1, classification_basis: null, estimation_method: null, source_dataset_id: null, min_age_years: null, max_age_years: null, assumptions: null }];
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
      return heightRows.map((result) => ({ ...base(tree), result_id: result.height_estimation_id, confidence: result.height_confidence_score ?? null, result_label: result.method ?? "Height estimate", numeric_value: result.height_meters ?? null, species_name: resolvedSpName, rank_no: null, classification_basis: null, estimation_method: result.method ?? null, source_dataset_id: result.source_dataset_id ?? null, min_age_years: null, max_age_years: null, assumptions: result.measurement_notes ?? null }));
    }
    const ageRows = Array.isArray(tree.age_estimations)
      ? tree.age_estimations
      : await queryClient.fetchQuery({
          queryKey: ["analysis-tree-age", tree.tree_observation_id],
          queryFn: () => resultsApi.getAgeResults(tree.tree_observation_id),
          staleTime: STALE_TIME.REFERENCE,
        });
    return ageRows.map((result) => ({ ...base(tree), result_id: result.age_estimation_id, confidence: result.confidence_score ?? null, result_label: "Approximate age", numeric_value: result.estimated_age_years ?? null, species_name: resolvedSpName, rank_no: null, classification_basis: null, estimation_method: null, source_dataset_id: null, min_age_years: result.min_estimated_age_years ?? null, max_age_years: result.max_estimated_age_years ?? null, assumptions: result.assumptions ?? null, growth_model_name: result.growth_model_id ?? null }));
  }));
  const allRecords = groups.flat();
  const activeRecords = allRecords.filter((record) => record.validation_status !== "rejected");
  const activeTrees = trees.filter((tree) => tree.validation_status !== "rejected");
  const start = (filters.page - 1) * filters.pageSize;
  const records = allRecords.slice(start, start + filters.pageSize);
  const confidences = activeRecords.map((record) => record.confidence).filter((value): value is number => value != null);
  const values = activeRecords.map((record) => record.numeric_value).filter((value): value is number => value != null).sort((a, b) => a - b);
  const series = (items: string[]) => [...new Set(items)].map((label) => ({ label, value: items.filter((item) => item === label).length }));
  const emptyCollection: FeatureCollection = { type: "FeatureCollection", features: [] };
  const pctThreshold = Math.round(confThreshold * 100);
  return {
    kind,
    context: { site_id: site.site_id, site_code: site.site_code, site_name: site.site_name, mission_id: mission.mission_id, mission_code: mission.mission_code, mission_title: mission.mission_title, mission_status: mission.status, survey_date: mission.actual_start_at ?? mission.planned_start_at ?? "", flight_count: flights.length, approved_flights: flights.filter((flight) => flight.status === "completed").length, coverage_target_ha: mission.coverage_target_hectares ?? null, coverage_completed_ha: Number(mission.coverage_completed_hectares ?? 0), processing_complete: jobs.some((job) => job.job_status === "completed"), validation_progress: { total: activeTrees.length, validated: activeTrees.filter((tree) => tree.validation_status !== "unvalidated").length }, conf_threshold: confThreshold },
    summary: { total: activeRecords.length, validated: activeRecords.filter((record) => record.validation_status !== "unvalidated").length, high_confidence: confidences.filter((value) => value >= .85).length, low_confidence: confidences.filter((value) => value < confThreshold).length, average: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null, median: values.length ? values[Math.floor(values.length / 2)] : null, minimum: values[0] ?? null, maximum: values.at(-1) ?? null },
    charts: { confidence_distribution: [{ label: "High (≥85%)", value: confidences.filter((value) => value >= .85).length }, { label: `Medium (${pctThreshold}-84%)`, value: confidences.filter((value) => value >= confThreshold && value < .85).length }, { label: `Low (<${pctThreshold}%)`, value: confidences.filter((value) => value < confThreshold).length }], by_flight: series(activeRecords.map((record) => record.flight_code ?? "Mission-level")), by_plot: [], by_species: series(activeRecords.map((record) => record.species_name).filter((value): value is string => Boolean(value))), validation: series(allRecords.map((record) => record.validation_status)), value_distribution: [], trend: [], ground_truth_comparison: [] },
    layers: { site_boundary: { type: "FeatureCollection", features: boundaries.map((boundary) => ({ type: "Feature", geometry: boundary.boundary_geom, properties: { boundary_id: boundary.boundary_id, name: boundary.boundary_name, is_approximate: true } })) }, mission_coverage: emptyCollection, flight_routes: emptyCollection, results: filteredTreeMap, validation_points: emptyCollection },
    records, available_species, total_count: allRecords.length, page: filters.page, page_size: filters.pageSize, missing_reasons: allRecords.length ? [] : ["processing_results_not_available"],
  };
}
