import { aiApi } from "../api/ai";
import { mediaApi, type MediaResource } from "../api/media";
import { operationsApi } from "../api/operations";
import { resultsApi } from "../api/results";
import { surveyPlanningApi } from "../api/surveyPlanning";
import type { PermissionCode } from "../lib/authz";
import { queryClient } from "../lib/queryClient";
import { queryKeys, STALE_TIME } from "../lib/queryKeys";

export interface MissionWorkspace {
  mission: Record<string, unknown>;
  site: Record<string, unknown>;
  team: Record<string, unknown>[];
  resources: {
    drones: Record<string, unknown>[];
    sensors: Record<string, unknown>[];
    batteries: Record<string, unknown>[];
  };
  plots: Record<string, unknown>[];
  coverage: Record<string, unknown>[];
  flights: Record<string, unknown>[];
  media: Record<string, unknown>[];
  processing_jobs: Record<string, unknown>[];
  result_counts: Record<string, number>;
}

export interface FlightWorkspace {
  flight: Record<string, unknown>;
  mission: Record<string, unknown>;
  site: Record<string, unknown>;
  pilot: Record<string, unknown>;
  checklists: Record<string, unknown>[];
  waypoints: Record<string, unknown>[];
  media: Record<string, unknown>[];
  sensor_data: Record<string, unknown>[];
  processing_jobs: Record<string, unknown>[];
}

const can = (permissions: readonly PermissionCode[], permission: PermissionCode) =>
  permissions.includes(permission);

async function listFlightCaptures(flightId: string): Promise<MediaResource[]> {
  const media: MediaResource[] = [];
  for (let page = 1; ; page++) {
    const result = await mediaApi.listMediaPage(flightId, { page, per_page: 100 });
    media.push(...result.data);
    if (typeof result.meta?.last_page !== "number" || page >= result.meta.last_page) return media;
  }
}

export const workflowService = {
  mission: async (id: string, permissions: readonly PermissionCode[]): Promise<MissionWorkspace> => {
    const detail = await queryClient.fetchQuery({
      queryKey: queryKeys.missions.detail(id),
      queryFn: () => operationsApi.getMission(id),
      staleTime: STALE_TIME.FAST,
    });
    const [siteDetail, plots, flights, treeCounts, treeList] = await Promise.all([
      can(permissions, "sites.read")
        ? queryClient.fetchQuery({
            queryKey: queryKeys.sites.detail(detail.mission.site_id),
            queryFn: () => surveyPlanningApi.getSite(detail.mission.site_id),
            staleTime: STALE_TIME.REFERENCE,
          })
        : Promise.resolve({ site: { site_id: detail.mission.site_id } }),
      can(permissions, "sites.read")
        ? queryClient.fetchQuery({
            queryKey: queryKeys.sites.plots(detail.mission.site_id),
            queryFn: () => surveyPlanningApi.listPlots(detail.mission.site_id),
            staleTime: STALE_TIME.REFERENCE,
          })
        : Promise.resolve([]),
      can(permissions, "flights.read")
        ? queryClient.fetchQuery({
            queryKey: queryKeys.missions.flights(id),
            queryFn: () => operationsApi.listFlights(id, { per_page: 100 }),
            staleTime: STALE_TIME.FAST,
          })
        : Promise.resolve([]),
      can(permissions, "results.read")
        ? resultsApi.getTreeCounts(id).catch(() => [])
        : Promise.resolve([]),
      can(permissions, "results.read")
        ? resultsApi.listTrees({ mission_id: id, per_page: 100 }).catch(() => [])
        : Promise.resolve([]),
    ]);

    const media = can(permissions, "media.read") && flights.length
      ? (await Promise.all(
          flights.map((flight) =>
            listFlightCaptures(flight.flight_session_id)
              .then((items) => items.map((item) => ({ ...item, flight_code: flight.flight_code })))
              .catch(() => []),
          ),
        )).flat()
      : [];

    const summaryTrees = treeCounts.reduce((sum, row) => sum + Number(row.total_detected_trees ?? 0), 0);
    const summaryValidated = treeCounts.reduce((sum, row) => sum + Number(row.validated_tree_count ?? 0), 0);
    const detectedTrees = summaryTrees || treeList.length;
    const validatedTrees = summaryValidated
      || treeList.filter((item) => item.validation_status === "validated" || item.validation_status === "corrected").length;

    const isApproved = Boolean(detail.mission.approved_by) || detail.mission.status === "approved";
    const missionStatus = isApproved && detail.mission.status === "planned" ? "approved" : detail.mission.status;
    return {
      mission: {
        ...detail.mission,
        status: missionStatus,
        title: detail.mission.mission_title,
        objective: detail.mission.mission_objective,
        coverage_target_ha: detail.mission.coverage_target_hectares ?? 0,
        coverage_completed_ha: detail.mission.coverage_completed_hectares ?? 0,
      },
      site: {
        ...siteDetail.site,
        name: "site_name" in siteDetail.site
          ? String(siteDetail.site.site_name)
          : detail.mission.site_id,
      },
      team: detail.team.map((member) => ({
        ...member,
        name: member.user_name ?? member.user_id,
        role: member.team_role,
      })),
      resources: { drones: [], sensors: [], batteries: [] },
      plots: plots as unknown as Record<string, unknown>[],
      coverage: [],
      flights: flights.map((flight) => ({
        ...flight,
        sortie_code: flight.flight_code,
        objective: flight.notes ?? "",
        review_status: "not_exposed",
        revision: 1,
      })),
      media: media as unknown as Record<string, unknown>[],
      processing_jobs: [],
      result_counts: { trees: detectedTrees, validated: validatedTrees },
    };
  },

  flight: async (id: string, permissions: readonly PermissionCode[]): Promise<FlightWorkspace> => {
    const detail = await operationsApi.getFlight(id);
    const [mission, media, sensorData] = await Promise.all([
      operationsApi.getMission(detail.flight.mission_id),
      can(permissions, "media.read")
        ? mediaApi.listMedia(id, { per_page: 100 })
        : Promise.resolve([]),
      can(permissions, "media.read")
        ? mediaApi.listFlightSensorDatasets(id).catch(() => [])
        : Promise.resolve([]),
    ]);
    const site = can(permissions, "sites.read")
      ? await surveyPlanningApi.getSite(mission.mission.site_id)
      : { site: { site_id: mission.mission.site_id } };

    return {
      flight: {
        ...detail.flight,
        sortie_code: detail.flight.flight_code,
        objective: detail.flight.notes ?? "",
        review_status: "not_exposed",
      },
      mission: { ...mission.mission, code: mission.mission.mission_code },
      site: {
        ...site.site,
        name: "site_name" in site.site ? String(site.site.site_name) : mission.mission.site_id,
      },
      pilot: { name: detail.flight.pilot_user_id },
      checklists: detail.checklists as unknown as Record<string, unknown>[],
      waypoints: [],
      media: media as unknown as Record<string, unknown>[],
      sensor_data: sensorData as unknown as Record<string, unknown>[],
      processing_jobs: [],
    };
  },

  tree: async (id: string, permissions: readonly PermissionCode[]): Promise<Record<string, unknown>> => {
    const detail = await queryClient.fetchQuery({
      queryKey: ["tree-detail", id],
      queryFn: () => resultsApi.getTree(id),
      staleTime: STALE_TIME.FAST,
    });
    const tree = detail.tree;
    const [mission, species, heights, ages] = await Promise.all([
      queryClient.fetchQuery({
        queryKey: queryKeys.missions.detail(tree.mission_id),
        queryFn: () => operationsApi.getMission(tree.mission_id),
        staleTime: STALE_TIME.FAST,
      }),
      queryClient.fetchQuery({
        queryKey: ["tree-species", id],
        queryFn: () => resultsApi.getSpeciesResults(id),
        staleTime: STALE_TIME.FAST,
      }),
      queryClient.fetchQuery({
        queryKey: ["tree-heights", id],
        queryFn: () => resultsApi.getHeightResults(id),
        staleTime: STALE_TIME.FAST,
      }),
      queryClient.fetchQuery({
        queryKey: ["tree-ages", id],
        queryFn: () => resultsApi.getAgeResults(id),
        staleTime: STALE_TIME.FAST,
      }),
    ]);
    const [site, flight] = await Promise.all([
      can(permissions, "sites.read")
        ? queryClient.fetchQuery({
            queryKey: queryKeys.sites.detail(mission.mission.site_id),
            queryFn: () => surveyPlanningApi.getSite(mission.mission.site_id),
            staleTime: STALE_TIME.REFERENCE,
          })
        : Promise.resolve({ site: { site_id: mission.mission.site_id } }),
      tree.flight_session_id && can(permissions, "flights.read")
        ? queryClient.fetchQuery({
            queryKey: ["flight-detail", tree.flight_session_id],
            queryFn: () => operationsApi.getFlight(tree.flight_session_id!),
            staleTime: STALE_TIME.FAST,
          })
        : Promise.resolve(null),
    ]);
    const modelRun = detail.model_run ?? {};
    const processingJobId = typeof modelRun.processing_job_id === "string"
      ? modelRun.processing_job_id
      : "";
    const job = processingJobId && can(permissions, "processing_jobs.manage")
      ? await queryClient.fetchQuery({
          queryKey: ["processing-job", processingJobId],
          queryFn: () => aiApi.getJob(processingJobId).then((item) => item.job).catch(() => null),
          staleTime: STALE_TIME.FAST,
        })
      : null;
    const topPredictedSpecies = species[0];
    const basisAiCategory =
      topPredictedSpecies?.classification_basis && typeof topPredictedSpecies.classification_basis.ai_category === "string"
        ? topPredictedSpecies.classification_basis.ai_category
        : null;
    const resolvedTreeSpecies =
      tree.final_species_name
      ?? topPredictedSpecies?.predicted_species_name
      ?? basisAiCategory
      ?? tree.ai_category
      ?? null;
    const sharedTreeProps = {
      tree_observation_id: tree.tree_observation_id,
      tree_code: tree.tree_code,
      mission_id: tree.mission_id,
      mission_code: mission.mission.mission_code,
      species_name: resolvedTreeSpecies,
      ai_category: tree.ai_category ?? null,
      detection_confidence: tree.detection_confidence ?? null,
      final_height_meters: tree.final_height_meters ?? null,
      final_estimated_age_years: tree.final_estimated_age_years ?? null,
      validation_status: tree.validation_status,
      bounding_box: tree.bounding_box ?? null,
      source_file_type: detail.source_media && typeof detail.source_media.file_type === "string" ? detail.source_media.file_type : null,
    };
    const locationFeature = tree.tree_location
      ? { type: "Feature", geometry: tree.tree_location, properties: sharedTreeProps }
      : null;
    const crownFeature = tree.crown_polygon
      ? { type: "Feature", geometry: tree.crown_polygon, properties: { ...sharedTreeProps, geometry_role: "crown" } }
      : null;

    return {
      observation: { ...tree, detection_confidence: tree.detection_confidence },
      mission: { ...mission.mission, id: mission.mission.mission_id, code: mission.mission.mission_code },
      site: {
        ...site.site,
        id: site.site.site_id,
        name: "site_name" in site.site ? String(site.site.site_name) : mission.mission.site_id,
      },
      flight: flight ? { ...flight.flight, id: flight.flight.flight_session_id, code: flight.flight.flight_code } : {},
      model: { name: "Model metadata", version: String(modelRun.model_version_id ?? "Not exposed") },
      processing_job: job ?? {},
      model_run: modelRun,
      source_media: detail.source_media ?? {},
      species_predictions: species.map((item) => {
        const rowAiCategory =
          item.classification_basis && typeof item.classification_basis.ai_category === "string"
            ? item.classification_basis.ai_category
            : null;
        return {
          ...item,
          predicted_species:
            item.predicted_species_name
            ?? rowAiCategory
            ?? tree.final_species_name
            ?? tree.ai_category
            ?? item.predicted_species_id
            ?? "Unclassified",
          predicted_common_name: item.predicted_common_name ?? null,
          ai_category: rowAiCategory ?? tree.ai_category ?? null,
          validation_status: tree.validation_status,
          is_ai_generated: Boolean(item.model_run_id ?? tree.model_run_id ?? tree.ai_category ?? rowAiCategory),
        };
      }),
      height_estimations: heights.map((item) => ({ ...item, height_m: item.height_meters, confidence_score: item.height_confidence_score })),
      age_estimations: ages.map((item) => ({ ...item, min_age_years: item.min_estimated_age_years, max_age_years: item.max_estimated_age_years, growth_model: item.growth_model_id })),
      validation_matches: [],
      map: { type: "FeatureCollection", features: [locationFeature, crownFeature].filter(Boolean) },
    };
  },

  pendingFlights: async () => [],
  submitFlight: async (_id?: string) => { throw new Error("Flight review submission is under construction in the Laravel API."); },
  reviewFlight: async (_id?: string, _decision?: string, _notes?: string) => { throw new Error("Flight review decisions are under construction in the Laravel API."); },
};
