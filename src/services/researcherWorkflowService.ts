import type { Geometry, Polygon } from "geojson";
import { supabase } from "./supabaseClient";

export type Coordinate = [longitude: number, latitude: number];

export interface PlanningBoundary {
  boundary_id: string;
  name: string;
  boundary_type: "main" | "restoration" | "exclusion";
  geometry: Polygon;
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
  center: Geometry;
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
  longitude: number;
  latitude: number;
}

export interface MissionSortieInput {
  sortie_code: string;
  objective: string;
  operator_user_id: string;
  drone_id: string;
  planned_start: string;
  altitude_m: number;
  route: Coordinate[];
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

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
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

export const researcherWorkflowService = {
  planningOptions(siteId?: string): Promise<MissionPlanningOptions> {
    return rpc("get_researcher_mission_planning_options", { p_site_id: siteId ?? null });
  },

  createSite(input: SurveySiteInput): Promise<{ site_id: string; site_code: string; name: string }> {
    return rpc("create_researcher_survey_site", { p_payload: input });
  },

  createBoundary(input: {
    site_id: string;
    name: string;
    boundary_type: PlanningBoundary["boundary_type"];
    geometry: Polygon;
    source?: string;
    notes?: string;
  }): Promise<{ boundary_id: string; site_id: string; area_hectares: number }> {
    return rpc("create_researcher_site_boundary", { p_payload: input });
  },

  createPlot(input: {
    site_id: string;
    plot_code: string;
    name: string;
    geometry: Polygon;
    description?: string;
  }): Promise<{ plot_id: string; site_id: string; area_square_meters: number }> {
    return rpc("create_researcher_monitoring_plot", { p_payload: input });
  },

  createMission(input: MissionJourneyInput): Promise<MissionJourneyResult> {
    return rpc("create_researcher_mission_journey_v2", { p_payload: input });
  },
};
