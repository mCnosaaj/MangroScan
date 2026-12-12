import type { Polygon, Point } from "geojson";
import type { ApiClient, ApiQuery } from "./client";
import type { DroneResource, BatteryResource, SensorResource } from "./hardwareCore";

interface Envelope<T> { data: T; meta?: Record<string, unknown> }
export interface SiteResource {
  site_id: string; organization_id: string; site_name: string; site_code: string;
  description?: string | null; province: string; city_municipality: string; barangay?: string | null;
  center_point?: Point | null; area_hectares?: number | null; environment_type: string;
  access_notes?: string | null; status: "active" | "archived"; created_by?: string | null;
  created_at?: string; updated_at?: string;
  boundaries?: BoundaryResource[];
  plots?: PlotResource[];
}
export interface BoundaryResource {
  boundary_id: string; site_id: string; boundary_name: string;
  boundary_type: "survey_area" | "no_fly_zone" | "restoration_area";
  boundary_geom: Polygon; source?: "manual" | "drone_map" | "imported_geojson";
  area_square_meters?: number | null;
  created_by?: string; created_at?: string; updated_at?: string;
}
export interface PlotResource {
  plot_id: string; site_id: string; plot_code: string; plot_name?: string | null;
  plot_geom: Polygon; area_square_meters?: number | null; description?: string | null;
  created_at?: string; updated_at?: string;
}
export interface MissionTeamCandidate { user_id: string; name: string; email: string; roles: Array<{ code: string; name: string }> }
export interface SiteDetail { site: SiteResource; counts: Record<string, number> }
export type SiteWrite = Pick<SiteResource, "site_name" | "site_code" | "province" | "city_municipality" | "environment_type"> & {
  description?: string; barangay?: string; center_point?: Point; area_hectares?: number; access_notes?: string;
};

export function createSurveyPlanningApi(client: ApiClient) {
  const unwrap = async <T>(request: Promise<Envelope<T>>) => (await request).data;
  return {
    listSites: (query: ApiQuery = {}) => unwrap(client.request<Envelope<SiteResource[]>>("/sites", { query })),
    createSite: (body: SiteWrite & { initial_boundary?: Polygon }) => unwrap(client.request<Envelope<SiteResource>>("/sites", { method: "POST", body })),
    getSite: (id: string, query: ApiQuery = {}) => unwrap(client.request<Envelope<SiteDetail>>(`/sites/${id}`, { query })),
    updateSite: (id: string, body: Partial<SiteWrite>) => unwrap(client.request<Envelope<SiteResource>>(`/sites/${id}`, { method: "PATCH", body })),
    replaceSite: (id: string, body: SiteWrite) => unwrap(client.request<Envelope<SiteResource>>(`/sites/${id}`, { method: "PUT", body })),
    deleteSite: (id: string) => client.request<void>(`/sites/${id}`, { method: "DELETE" }),
    listBoundaries: (siteId: string) => unwrap(client.request<Envelope<BoundaryResource[]>>(`/sites/${siteId}/boundaries`)),
    createBoundary: (siteId: string, body: Omit<BoundaryResource, "boundary_id" | "site_id" | "created_by" | "created_at" | "updated_at">) =>
      unwrap(client.request<Envelope<BoundaryResource>>(`/sites/${siteId}/boundaries`, { method: "POST", body })),
    getBoundary: (id: string) => unwrap(client.request<Envelope<BoundaryResource>>(`/boundaries/${id}`)),
    updateBoundary: (id: string, body: Partial<Omit<BoundaryResource, "boundary_id" | "site_id" | "created_by" | "created_at" | "updated_at">>) =>
      unwrap(client.request<Envelope<BoundaryResource>>(`/boundaries/${id}`, { method: "PATCH", body })),
    replaceBoundary: (id: string, body: Omit<BoundaryResource, "boundary_id" | "site_id" | "created_by" | "created_at" | "updated_at">) =>
      unwrap(client.request<Envelope<BoundaryResource>>(`/boundaries/${id}`, { method: "PUT", body })),
    deleteBoundary: (id: string) => client.request<void>(`/boundaries/${id}`, { method: "DELETE" }),
    listPlots: (siteId: string) => unwrap(client.request<Envelope<PlotResource[]>>(`/sites/${siteId}/plots`)),
    createPlot: (siteId: string, body: Omit<PlotResource, "plot_id" | "site_id" | "created_at" | "updated_at"> & { site_boundary_id?: string }) =>
      unwrap(client.request<Envelope<PlotResource>>(`/sites/${siteId}/plots`, { method: "POST", body })),
    getPlot: (id: string) => unwrap(client.request<Envelope<PlotResource>>(`/plots/${id}`)),
    updatePlot: (id: string, body: Partial<Omit<PlotResource, "plot_id" | "site_id" | "created_at" | "updated_at">> & { archive?: boolean }) =>
      unwrap(client.request<Envelope<PlotResource>>(`/plots/${id}`, { method: "PATCH", body })),
    replacePlot: (id: string, body: Omit<PlotResource, "plot_id" | "site_id" | "created_at" | "updated_at">) =>
      unwrap(client.request<Envelope<PlotResource>>(`/plots/${id}`, { method: "PUT", body })),
    deletePlot: (id: string) => client.request<void>(`/plots/${id}`, { method: "DELETE" }),
    listMissionTeamCandidates: () => unwrap(client.request<Envelope<MissionTeamCandidate[]>>("/mission-team-candidates")),
    getLookups: (query: ApiQuery = {}) => unwrap(client.request<Envelope<LookupsData>>("/lookups", { query })),
  };
}

export interface LookupsData {
  sites?: SiteResource[];
  drones?: DroneResource[];
  sensors?: SensorResource[];
  batteries?: BatteryResource[];
  ai_models?: Record<string, unknown>[];
  team_candidates?: MissionTeamCandidate[];
}
