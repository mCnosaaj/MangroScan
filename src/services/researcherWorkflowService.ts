import type { Geometry, Polygon } from "geojson";
import {
  surveyPlanningApi,
  type BoundaryResource,
  type PlotResource,
  type SiteResource,
} from "../api/surveyPlanning";
import { authApi } from "../api/auth";
import { hardwareApi } from "../api/hardware";
import { operationsApi } from "../api/operations";
import { ApiError } from "../api/client";
import { queryClient } from "../lib/queryClient";
import { queryKeys, STALE_TIME } from "../lib/queryKeys";

export type Coordinate = [longitude: number, latitude: number];

export interface PlanningBoundary {
  boundary_id: string;
  name: string;
  boundary_type: "main" | "restoration" | "exclusion";
  geometry: Polygon;
  area_square_meters?: number | null;
}

export interface PlanningPlot {
  plot_id: string;
  plot_code: string;
  name: string;
  area_square_meters: number | null;
  geometry: Polygon;
}

export interface PlanningSite {
  site_id: string;
  site_code: string;
  name: string;
  area_hectares: number | null;
  location: string;
  access_notes: string;
  center: Geometry | null;
  boundaries: PlanningBoundary[];
  plots: PlanningPlot[];
  latest_mission: {
    mission_id: string;
    mission_code: string;
    title: string;
    planned_start: string;
    status: string;
  } | null;
}

export interface PlanningPerson {
  user_id: string;
  name: string;
  email: string;
  role_code: string;
  role_name: string;
  role_codes?: string[];
}

export interface PlanningDrone {
  drone_id: string;
  asset_code: string;
  name: string;
  manufacturer: string | null;
  model: string | null;
  status: string;
}

export interface PlanningSensor {
  sensor_id: string;
  drone_id: string | null;
  asset_code: string;
  name: string;
  sensor_type: string;
  model: string | null;
  status: string;
  calibration: {
    calibrated_at: string;
    valid_until: string | null;
    is_valid: boolean;
    method: string;
  } | null;
}

export interface PlanningBattery {
  battery_id: string;
  asset_code: string;
  serial_number: string | null;
  health_percent: number | null;
  cycle_count: number;
  status: string;
}

export interface MissionPlanningOptions {
  sites: PlanningSite[];
  people: PlanningPerson[];
  drones: PlanningDrone[];
  sensors: PlanningSensor[];
  batteries: PlanningBattery[];
}

export interface SurveySiteInput {
  site_code: string;
  name: string;
  description: string;
  country: string;
  province: string;
  city_municipality: string;
  barangay: string;
  area_hectares?: number;
  environment_type: string;
  access_notes: string;
  status: "active" | "inactive" | "archived";
  longitude?: number;
  latitude?: number;
  initial_boundary?: Polygon;
}

export interface MissionSortieInput {
  sortie_code: string;
  objective: string;
  operator_user_id: string;
  drone_id: string;
  planned_start: string;
  altitude_m?: number;
  speed_mps?: number;
  route?: Coordinate[];
  flight_mode: "autonomous" | "manual";
  coverage_geometry?: Polygon;
}

export interface MissionJourneyInput {
  site_id: string;
  mission_code: string;
  title: string;
  objective: string;
  planned_start: string;
  planned_end: string;
  coverage_target_ha?: number;
  priority: "low" | "medium" | "high" | "urgent";
  notes: string;
  coverage: { geometry: Polygon; source: string };
  excluded_areas: Array<{ geometry: Polygon }>;
  plot_ids: string[];
  team: Array<{ user_id: string; team_role: string }>;
  drone_ids: string[];
  sensor_ids: string[];
  battery_ids: string[];
  sorties: MissionSortieInput[];
}

export interface MissionJourneyResult {
  mission_id: string;
  mission_code: string;
  status: string;
  team_count: number;
  drone_count: number;
  sensor_count: number;
  battery_count: number;
  sortie_count: number;
  coverage_count: number;
}

export function polygonFromCoordinates(coordinates: Coordinate[]): Polygon {
  if (coordinates.length < 3) {
    throw new Error("A polygon needs at least three map points.");
  }
  const ring = coordinates.map(([longitude, latitude]) => [longitude, latitude]);
  const first = ring[0];
  const last = ring.at(-1);
  if (!last || first[0] !== last[0] || first[1] !== last[1]) {
    ring.push([...first]);
  }
  return { type: "Polygon", coordinates: [ring] };
}

async function invalidateSiteAndPlanningCaches(): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.sites.all }),
    queryClient.invalidateQueries({ queryKey: ["siteGeometryOptions"] }),
    queryClient.invalidateQueries({ queryKey: ["planningOptions"] }),
    queryClient.invalidateQueries({ queryKey: ["analysis-scopes"] }),
  ]);
}

export const researcherWorkflowService = {
  async siteGeometryOptions(siteId?: string, forceRefresh = false): Promise<MissionPlanningOptions> {
    if (forceRefresh) {
      await queryClient.invalidateQueries({ queryKey: queryKeys.sites.all });
      await queryClient.invalidateQueries({ queryKey: ["siteGeometryOptions"] });
    }
    return queryClient.fetchQuery({
      queryKey: ["siteGeometryOptions", siteId ?? "all"],
      staleTime: STALE_TIME.FAST,
      queryFn: async () => {
        const rawSites = await queryClient.fetchQuery({
          queryKey: queryKeys.sites.list({ per_page: 100, include: "boundaries,plots" }),
          queryFn: () => surveyPlanningApi.listSites({ per_page: 100, include: "boundaries,plots" }),
          staleTime: STALE_TIME.FAST,
        });

        let siteList: SiteResource[] = Array.isArray(rawSites) ? [...rawSites] : [...((rawSites as { data?: SiteResource[] })?.data ?? [])];
        if (siteId && !siteList.some((candidate) => candidate.site_id === siteId)) {
          const single = await surveyPlanningApi.getSite(siteId, { include: "boundaries,plots" }).catch(() => null);
          if (single?.site) {
            siteList = [single.site, ...siteList];
          }
        }
        const targetSiteId = siteId || siteList[0]?.site_id;
        const planningSites = await Promise.all(siteList.map(async (site: SiteResource): Promise<PlanningSite> => {
          let boundaries = site.boundaries ?? [];
          let plots = site.plots ?? [];
          if (site.boundaries === undefined && site.site_id === targetSiteId) {
            boundaries = await queryClient.fetchQuery({
              queryKey: queryKeys.sites.boundaries(site.site_id),
              queryFn: () => surveyPlanningApi.listBoundaries(site.site_id),
              staleTime: STALE_TIME.REFERENCE,
            }).catch(() => []);
          }
          if (site.plots === undefined && site.site_id === targetSiteId) {
            plots = await queryClient.fetchQuery({
              queryKey: queryKeys.sites.plots(site.site_id),
              queryFn: () => surveyPlanningApi.listPlots(site.site_id),
              staleTime: STALE_TIME.REFERENCE,
            }).catch(() => []);
          }
          return {
            site_id: site.site_id,
            site_code: site.site_code,
            name: site.site_name,
            area_hectares: site.area_hectares != null && Number.isFinite(Number(site.area_hectares)) ? Number(site.area_hectares) : null,
            location: [site.barangay, site.city_municipality, site.province].filter(Boolean).join(", "),
            access_notes: site.access_notes ?? "",
            center: site.center_point ?? null,
            boundaries: (Array.isArray(boundaries) ? boundaries : [])
              .filter((boundary: BoundaryResource) => Boolean(boundary?.boundary_geom))
              .map((boundary: BoundaryResource) => ({
                boundary_id: boundary.boundary_id,
                name: boundary.boundary_name,
                boundary_type: boundary.boundary_type === "survey_area"
                  ? "main"
                  : boundary.boundary_type === "restoration_area" ? "restoration" : "exclusion",
                geometry: boundary.boundary_geom,
                area_square_meters: boundary.area_square_meters ?? null,
              })),
            plots: (Array.isArray(plots) ? plots : [])
              .filter((plot: PlotResource) => Boolean(plot?.plot_geom))
              .map((plot: PlotResource) => ({
                plot_id: plot.plot_id,
                plot_code: plot.plot_code,
                name: plot.plot_name ?? plot.plot_code,
                area_square_meters: plot.area_square_meters != null && Number.isFinite(Number(plot.area_square_meters)) ? Number(plot.area_square_meters) : null,
                geometry: plot.plot_geom,
              })),
            latest_mission: null,
          };
        }));

        return {
          sites: planningSites,
          people: [],
          drones: [],
          sensors: [],
          batteries: [],
        };
      },
    });
  },
  async planningOptions(siteId?: string): Promise<MissionPlanningOptions> {
    return queryClient.fetchQuery({
      queryKey: ["planningOptions", siteId ?? "all"],
      staleTime: STALE_TIME.REFERENCE,
      queryFn: async () => {
        // Try unified lookups endpoint first (1 request), fall back gracefully
        const lookups = await surveyPlanningApi.getLookups().catch(() => null);

        let rawSites: SiteResource[] = (lookups?.sites as SiteResource[]) ?? [];
        if (!rawSites.length) {
          rawSites = await surveyPlanningApi.listSites({ per_page: 100, include: "boundaries,plots" });
        }

        const targetSiteId = siteId || rawSites[0]?.site_id;
        const planningSites = await Promise.all(rawSites.map(async (site): Promise<PlanningSite> => {
          let boundaries = site.boundaries ?? [];
          let plots = site.plots ?? [];
          if (!boundaries.length && site.site_id === targetSiteId) {
            boundaries = await surveyPlanningApi.listBoundaries(site.site_id).catch(() => []);
          }
          if (!plots.length && site.site_id === targetSiteId) {
            plots = await surveyPlanningApi.listPlots(site.site_id).catch(() => []);
          }
          return {
            site_id: site.site_id,
            site_code: site.site_code,
            name: site.site_name,
            area_hectares: site.area_hectares != null && Number.isFinite(Number(site.area_hectares)) ? Number(site.area_hectares) : null,
            location: [site.barangay, site.city_municipality, site.province].filter(Boolean).join(", "),
            access_notes: site.access_notes ?? "",
            center: site.center_point ?? null,
            boundaries: (Array.isArray(boundaries) ? boundaries : [])
              .filter((boundary: BoundaryResource) => Boolean(boundary?.boundary_geom))
              .map((boundary: BoundaryResource) => ({
                boundary_id: boundary.boundary_id,
                name: boundary.boundary_name,
                boundary_type: boundary.boundary_type === "survey_area"
                  ? "main"
                  : boundary.boundary_type === "restoration_area" ? "restoration" : "exclusion",
                geometry: boundary.boundary_geom,
                area_square_meters: boundary.area_square_meters ?? null,
              })),
            plots: (Array.isArray(plots) ? plots : [])
              .filter((plot: PlotResource) => Boolean(plot?.plot_geom))
              .map((plot: PlotResource) => ({
                plot_id: plot.plot_id,
                plot_code: plot.plot_code,
                name: plot.plot_name ?? plot.plot_code,
                area_square_meters: plot.area_square_meters != null && Number.isFinite(Number(plot.area_square_meters)) ? Number(plot.area_square_meters) : null,
                geometry: plot.plot_geom,
              })),
            latest_mission: null,
          };
        }));

        const identityPromise = authApi.me();
        let drones = lookups?.drones;
        let candidates = lookups?.team_candidates;
        let batteries = lookups?.batteries;

        if (!drones || !candidates || !batteries) {
          const [d, c, b] = await Promise.all([
            drones ? Promise.resolve(drones) : hardwareApi.listDrones({ per_page: 100 }).catch(() => []),
            candidates ? Promise.resolve(candidates) : surveyPlanningApi.listMissionTeamCandidates().catch(() => []),
            batteries ? Promise.resolve(batteries) : hardwareApi.listBatteries({ per_page: 100 }).catch(() => []),
          ]);
          drones = d;
          candidates = c;
          batteries = b;
        }

        const identity = await identityPromise;
        const safeCandidates = candidates ?? [];
        const safeDrones = drones ?? [];
        const safeBatteries = batteries ?? [];
        const people: PlanningPerson[] = safeCandidates.map((candidate) => ({
          user_id: candidate.user_id,
          name: candidate.name,
          email: candidate.email,
          role_code: candidate.roles[0]?.code ?? "observer",
          role_name: candidate.roles[0]?.name ?? "Organization member",
          role_codes: candidate.user_id === identity.user.user_id
            ? [...new Set([...candidate.roles.map((role) => role.code), "researcher"])]
            : candidate.roles.map((role) => role.code),
        }));
        if (!people.some((person) => person.user_id === identity.user.user_id)) {
          people.unshift({
            user_id: identity.user.user_id,
            name: [identity.user.first_name, identity.user.last_name].filter(Boolean).join(" ") || identity.user.email,
            email: identity.user.email,
            role_code: "researcher",
            role_name: "Researcher (myself)",
            role_codes: ["researcher"],
          });
        }
        return {
          sites: planningSites,
          people,
          drones: safeDrones.map((drone) => ({
            drone_id: drone.drone_id,
            asset_code: drone.drone_id,
            name: drone.drone_name,
            manufacturer: null,
            model: drone.model ?? null,
            status: drone.status,
          })),
          sensors: [],
          batteries: safeBatteries.map((b) => ({
            battery_id: b.battery_id,
            asset_code: b.battery_code,
            serial_number: b.battery_code,
            health_percent: 100,
            cycle_count: 0,
            status: b.status,
          })),
        };
      },
    });
  },

  async createSite(input: SurveySiteInput): Promise<{ site_id: string; site_code: string; name: string }> {
    if (input.status === "archived") throw new Error("New sites cannot be archived.");
    const site = await surveyPlanningApi.createSite({
      site_code: input.site_code,
      site_name: input.name,
      description: input.description || undefined,
      province: input.province,
      city_municipality: input.city_municipality,
      barangay: input.barangay || undefined,
      area_hectares: input.area_hectares,
      environment_type: input.environment_type,
      access_notes: input.access_notes || undefined,
      center_point: input.longitude !== undefined && input.latitude !== undefined
        ? { type: "Point", coordinates: [input.longitude, input.latitude] } : undefined,
      initial_boundary: input.initial_boundary,
    });
    await invalidateSiteAndPlanningCaches();
    return { site_id: site.site_id, site_code: site.site_code, name: site.site_name };
  },

  async createBoundary(input: {
    site_id: string;
    name: string;
    boundary_type: PlanningBoundary["boundary_type"];
    geometry: Polygon;
    source?: string;
    notes?: string;
  }): Promise<{ boundary_id: string; site_id: string; area_hectares: number }> {
    const boundary = await surveyPlanningApi.createBoundary(input.site_id, {
      boundary_name: input.name,
      boundary_type: input.boundary_type === "main"
        ? "survey_area"
        : input.boundary_type === "restoration" ? "restoration_area" : "no_fly_zone",
      boundary_geom: input.geometry,
      source: input.source === "imported_geojson" ? "imported_geojson" : "manual",
    });
    await invalidateSiteAndPlanningCaches();
    return { boundary_id: boundary.boundary_id, site_id: boundary.site_id, area_hectares: 0 };
  },

  async createPlot(input: {
    site_id: string;
    site_boundary_id?: string;
    plot_code: string;
    name: string;
    geometry: Polygon;
    description?: string;
  }): Promise<{ plot_id: string; site_id: string; area_square_meters: number }> {
    const plot = await surveyPlanningApi.createPlot(input.site_id, {
      plot_code: input.plot_code,
      plot_name: input.name || undefined,
      plot_geom: input.geometry,
      site_boundary_id: input.site_boundary_id,
      description: input.description || undefined,
    });
    await invalidateSiteAndPlanningCaches();
    return {
      plot_id: plot.plot_id,
      site_id: plot.site_id,
      area_square_meters: plot.area_square_meters ?? 0,
    };
  },

  async createMission(input: MissionJourneyInput): Promise<MissionJourneyResult> {
    let mission;
    try {
      mission = await operationsApi.createMission({
        site_id: input.site_id,
        mission_code: input.mission_code,
        mission_title: input.title,
        mission_objective: input.objective,
        planned_start_at: input.planned_start,
        planned_end_at: input.planned_end,
        coverage_target_hectares: input.coverage_target_ha,
        planned_coverage: input.coverage.geometry,
      });
    } catch (failure) {
      const missionCodeErrors = failure instanceof ApiError ? failure.fieldErrors.mission_code ?? [] : [];
      const isDuplicateMissionCode = missionCodeErrors.some((message) => /already been taken|already exists|unique/i.test(message));
      if (!(failure instanceof ApiError) || failure.status !== 422 || !isDuplicateMissionCode) throw failure;
      const existing = (await operationsApi.listMissions({ search: input.mission_code, per_page: 100 }))
        .find((candidate) => candidate.site_id === input.site_id && candidate.mission_code === input.mission_code && candidate.status === "planned");
      if (!existing || existing.mission_title !== input.title || existing.mission_objective !== input.objective) throw failure;
      const sameArea = JSON.stringify(existing.planned_coverage?.coordinates) === JSON.stringify(input.coverage.geometry.coordinates);
      mission = sameArea ? existing : await operationsApi.updateMission(existing.mission_id, {
        site_id: input.site_id,
        mission_code: input.mission_code,
        mission_title: input.title,
        mission_objective: input.objective,
        planned_coverage: input.coverage.geometry,
      });
    }
    const team = input.team.map((member) => ({
      user_id: member.user_id,
      team_role: member.team_role === "drone_operator"
        ? "pilot" as const
        : member.team_role === "environmental_specialist" ? "validator" as const
          : member.team_role === "researcher" ? "researcher" as const : "observer" as const,
    })).filter((member, index, members) =>
      members.findIndex((candidate) => candidate.user_id === member.user_id) === index);
    if (team.length) await operationsApi.setMissionTeam(mission.mission_id, team);
    const existingFlights = await operationsApi.listFlights(mission.mission_id, { per_page: 100 });
    for (const sortie of input.sorties) {
      const existing = existingFlights.find((candidate) => candidate.flight_code === sortie.sortie_code.toUpperCase());
      const flight = {
        drone_id: sortie.drone_id,
        pilot_user_id: sortie.operator_user_id,
        flight_code: sortie.sortie_code,
        flight_mode: sortie.flight_mode,
        planned_altitude_meters: sortie.altitude_m,
        notes: `${sortie.objective}\nPlanned start: ${sortie.planned_start}`,
        waypoints: sortie.flight_mode === "autonomous" ? sortie.route?.map(([longitude, latitude], sequence_no) => ({
          sequence_no,
          location: { type: "Point" as const, coordinates: [longitude, latitude] },
          altitude_meters: sortie.altitude_m,
          speed_mps: sortie.speed_mps,
          action: "capture" as const,
        })) : undefined,
      };
      if (existing) await operationsApi.updateFlight(existing.flight_session_id, flight);
      else await operationsApi.createFlight(mission.mission_id, flight);
    }
    return {
      mission_id: mission.mission_id,
      mission_code: mission.mission_code,
      status: mission.status,
      team_count: team.length,
      drone_count: new Set(input.sorties.map((sortie) => sortie.drone_id)).size,
      sensor_count: input.sensor_ids.length,
      battery_count: 0,
      sortie_count: input.sorties.length,
      coverage_count: 1,
    };
  },
};
