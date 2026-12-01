import type { FeatureCollection } from "geojson";
import { operationsApi } from "../api/operations";
import { surveyPlanningApi } from "../api/surveyPlanning";
import { resultsApi, type TreeObservationResource } from "../api/results";
import { aiApi } from "../api/ai";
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
  const [sitesResult, missionsResult, modelsResult] = await Promise.allSettled([
    surveyPlanningApi.listSites({ per_page: 100 }),
    operationsApi.listMissions({ per_page: 100 }),
    aiApi.listModels(),
  ]);

  const sites = sitesResult.status === "fulfilled" ? sitesResult.value : [];
  const missions = missionsResult.status === "fulfilled" ? missionsResult.value : [];
  const models = modelsResult.status === "fulfilled" ? modelsResult.value : [];

  const siteNames = new Map(sites.map((site) => [site.site_id, site.site_name]));
  const modelDetails = (
    await Promise.allSettled(models.map((model) => aiApi.getModel(model.model_id)))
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
        operationsApi.listFlights(mission.mission_id, { per_page: 100 }),
        resultsApi.listTrees({ mission_id: mission.mission_id, per_page: 100 }),
      ]);
      const flights = flightsResult.status === "fulfilled" ? flightsResult.value : [];
      const trees = treesResult.status === "fulfilled" ? treesResult.value : [];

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
          tree_detection: trees.length,
          species_classification: trees.filter((tree) => tree.final_species_id).length,
          canopy_height: trees.filter((tree) => tree.final_height_meters != null).length,
          age_approximation: trees.filter((tree) => tree.final_estimated_age_years != null).length,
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
}

export async function getAnalysisPayload(kind: AnalysisKind, filters: AnalysisFilters): Promise<AnalysisPayload> {
  const missionDetail = await queryClient.fetchQuery({
    queryKey: queryKeys.missions.detail(filters.missionId),
    queryFn: () => operationsApi.getMission(filters.missionId),
    staleTime: STALE_TIME.FAST,
  });
  const mission = missionDetail.mission;
  const [siteDetailResult, flightsResult, rawTreesResult, treeMapResult, boundariesResult, jobsResult, scopesResult] = await Promise.allSettled([
    queryClient.fetchQuery({
      queryKey: queryKeys.sites.detail(mission.site_id),
      queryFn: () => surveyPlanningApi.getSite(mission.site_id),
      staleTime: STALE_TIME.REFERENCE,
    }),
    queryClient.fetchQuery({
      queryKey: queryKeys.missions.flights(mission.mission_id),
      queryFn: () => operationsApi.listFlights(mission.mission_id, { per_page: 100 }),
      staleTime: STALE_TIME.FAST,
    }),
    queryClient.fetchQuery({
      queryKey: ["analysis-trees", mission.mission_id, filters.flightId ?? "", filters.validationStatus ?? "", filters.confidenceMin ?? ""],
      queryFn: () => resultsApi.listTrees({
        mission_id: mission.mission_id,
        ...(filters.flightId ? { flight_id: filters.flightId } : {}),
        ...(filters.validationStatus && ["unvalidated", "validated", "corrected", "rejected"].includes(filters.validationStatus) ? { validation_status: filters.validationStatus } : {}),
        ...(filters.confidenceMin !== undefined ? { min_confidence: filters.confidenceMin } : {}),
        include: "source_media,model_run",
        per_page: 100,
      }),
      staleTime: STALE_TIME.FAST,
    }),
    queryClient.fetchQuery({
      queryKey: ["analysis-tree-geojson", mission.mission_id],
      queryFn: () => resultsApi.getTreeGeoJson(mission.mission_id),
      staleTime: STALE_TIME.FAST,
    }),
    queryClient.fetchQuery({
      queryKey: ["site-boundaries", mission.site_id],
      queryFn: () => surveyPlanningApi.listBoundaries(mission.site_id),
      staleTime: STALE_TIME.REFERENCE,
    }),
    queryClient.fetchQuery({
      queryKey: ["mission-jobs", mission.mission_id],
      queryFn: () => aiApi.listJobs({ mission_id: mission.mission_id, per_page: 100 }),
      staleTime: STALE_TIME.FAST,
    }),
    queryClient.fetchQuery({
      queryKey: ["validation-scopes"],
      queryFn: () => validationApi.scopes().catch(() => null),
      staleTime: STALE_TIME.REFERENCE,
    }),
  ]);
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
      const resolvedSpecies = (spId && speciesLookup.get(spId)) || (typeof props.species_name === "string" ? props.species_name : null);
      return {
        ...feat,
        properties: {
          ...props,
          mission_id: mission.mission_id,
          mission_code: mission.mission_code,
          ...(resolvedSpecies ? { species: resolvedSpecies, species_name: resolvedSpecies } : {}),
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
    validation_status: tree.validation_status, ground_truth_height_m: null, height_error_m: null, ground_truth_age_years: null, age_error_years: null,
    growth_model_name: null, location: tree.tree_location ?? { type: "GeometryCollection", geometries: [] }, crown_polygon: tree.crown_polygon ?? null,
    bounding_box: tree.bounding_box ?? null, created_at: tree.created_at ?? "",
  });
  const groups = await Promise.all(trees.map(async (tree): Promise<AnalysisRecord[]> => {
    const resolvedSpName = tree.final_species_id ? (speciesLookup.get(tree.final_species_id) ?? tree.final_species_id) : null;
    if (kind === "tree-detection") return [{ ...base(tree), result_id: tree.tree_observation_id, confidence: tree.detection_confidence ?? null, result_label: resolvedSpName ?? "Tree detection", numeric_value: null, species_name: resolvedSpName, rank_no: null, classification_basis: null, estimation_method: null, source_dataset_id: null, min_age_years: null, max_age_years: null, assumptions: null }];
    if (kind === "species-classification") return (await resultsApi.getSpeciesResults(tree.tree_observation_id)).map((result) => ({ ...base(tree), result_id: result.classification_result_id, confidence: result.confidence_score ?? null, result_label: (result.predicted_species_id ? speciesLookup.get(result.predicted_species_id) : null) ?? result.predicted_species_id ?? resolvedSpName ?? "Unclassified", numeric_value: null, species_name: (result.predicted_species_id ? speciesLookup.get(result.predicted_species_id) : null) ?? result.predicted_species_id ?? resolvedSpName, rank_no: result.rank_no ?? null, classification_basis: result.classification_basis ?? null, estimation_method: null, source_dataset_id: null, min_age_years: null, max_age_years: null, assumptions: null }));
    if (kind === "canopy-height") return (await resultsApi.getHeightResults(tree.tree_observation_id)).map((result) => ({ ...base(tree), result_id: result.height_estimation_id, confidence: result.height_confidence_score ?? null, result_label: result.method ?? "Height estimate", numeric_value: result.height_meters ?? null, species_name: resolvedSpName, rank_no: null, classification_basis: null, estimation_method: result.method ?? null, source_dataset_id: result.source_dataset_id ?? null, min_age_years: null, max_age_years: null, assumptions: result.measurement_notes ?? null }));
    return (await resultsApi.getAgeResults(tree.tree_observation_id)).map((result) => ({ ...base(tree), result_id: result.age_estimation_id, confidence: result.confidence_score ?? null, result_label: "Approximate age", numeric_value: result.estimated_age_years ?? null, species_name: resolvedSpName, rank_no: null, classification_basis: null, estimation_method: null, source_dataset_id: null, min_age_years: result.min_estimated_age_years ?? null, max_age_years: result.max_estimated_age_years ?? null, assumptions: result.assumptions ?? null, growth_model_name: result.growth_model_id ?? null }));
  }));
  const allRecords = groups.flat();
  const start = (filters.page - 1) * filters.pageSize;
  const records = allRecords.slice(start, start + filters.pageSize);
  const confidences = allRecords.map((record) => record.confidence).filter((value): value is number => value != null);
  const values = allRecords.map((record) => record.numeric_value).filter((value): value is number => value != null).sort((a, b) => a - b);
  const series = (items: string[]) => [...new Set(items)].map((label) => ({ label, value: items.filter((item) => item === label).length }));
  const emptyCollection: FeatureCollection = { type: "FeatureCollection", features: [] };
  return {
    kind,
    context: { site_id: site.site_id, site_code: site.site_code, site_name: site.site_name, mission_id: mission.mission_id, mission_code: mission.mission_code, mission_title: mission.mission_title, mission_status: mission.status, survey_date: mission.actual_start_at ?? mission.planned_start_at ?? "", flight_count: flights.length, approved_flights: flights.filter((flight) => flight.status === "completed").length, coverage_target_ha: mission.coverage_target_hectares ?? null, coverage_completed_ha: Number(mission.coverage_completed_hectares ?? 0), processing_complete: jobs.some((job) => job.job_status === "completed"), validation_progress: { total: trees.length, validated: trees.filter((tree) => tree.validation_status !== "unvalidated").length } },
    summary: { total: allRecords.length, validated: allRecords.filter((record) => record.validation_status !== "unvalidated").length, high_confidence: confidences.filter((value) => value >= .85).length, low_confidence: confidences.filter((value) => value < .65).length, average: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null, median: values.length ? values[Math.floor(values.length / 2)] : null, minimum: values[0] ?? null, maximum: values.at(-1) ?? null },
    charts: { confidence_distribution: [{ label: "High (≥85%)", value: confidences.filter((value) => value >= .85).length }, { label: "Medium", value: confidences.filter((value) => value >= .65 && value < .85).length }, { label: "Low (<65%)", value: confidences.filter((value) => value < .65).length }], by_flight: series(allRecords.map((record) => record.flight_code ?? "Mission-level")), by_plot: [], by_species: series(allRecords.map((record) => record.species_name).filter((value): value is string => Boolean(value))), validation: series(allRecords.map((record) => record.validation_status)), value_distribution: [], trend: [], ground_truth_comparison: [] },
    layers: { site_boundary: { type: "FeatureCollection", features: boundaries.map((boundary) => ({ type: "Feature", geometry: boundary.boundary_geom, properties: { boundary_id: boundary.boundary_id, name: boundary.boundary_name, is_approximate: true } })) }, mission_coverage: emptyCollection, flight_routes: emptyCollection, results: filteredTreeMap, validation_points: emptyCollection },
    records, available_species, total_count: allRecords.length, page: filters.page, page_size: filters.pageSize, missing_reasons: allRecords.length ? [] : ["processing_results_not_available"],
  };
}
