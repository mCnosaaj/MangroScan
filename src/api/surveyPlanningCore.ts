import type { Polygon, Point } from "geojson";
import type { ApiClient, ApiQuery } from "./client";

interface Envelope<T> { data: T; meta?: Record<string, unknown> }
export interface SiteResource {
  site_id: string; organization_id: string; site_name: string; site_code: string;
  description?: string | null; province: string; city_municipality: string; barangay?: string | null;
  center_point?: Point | null; area_hectares?: number | null; environment_type: string;
  access_notes?: string | null; status: "active" | "archived"; created_by?: string | null;
  created_at?: string; updated_at?: string;
}
export interface BoundaryResource {
  boundary_id: string; site_id: string; boundary_name: string;
  boundary_type: "survey_area" | "no_fly_zone" | "restoration_area";
  boundary_geom: Polygon; source?: "manual" | "drone_map" | "imported_geojson";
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
    createSite: (body: SiteWrite) => unwrap(client.request<Envelope<SiteResource>>("/sites", { method: "POST", body })),
    getSite: (id: string) => unwrap(client.request<Envelope<SiteDetail>>(`/sites/${id}`)),
    updateSite: (id: string, body: SiteWrite) => unwrap(client.request<Envelope<SiteResource>>(`/sites/${id}`, { method: "PATCH", body })),
    listBoundaries: (siteId: string) => unwrap(client.request<Envelope<BoundaryResource[]>>(`/sites/${siteId}/boundaries`)),
    createBoundary: (siteId: string, body: Omit<BoundaryResource, "boundary_id" | "site_id" | "created_by" | "created_at" | "updated_at">) =>
      unwrap(client.request<Envelope<BoundaryResource>>(`/sites/${siteId}/boundaries`, { method: "POST", body })),
    updateBoundary: (id: string, body: Omit<BoundaryResource, "boundary_id" | "site_id" | "created_by" | "created_at" | "updated_at">) =>
      unwrap(client.request<Envelope<BoundaryResource>>(`/boundaries/${id}`, { method: "PATCH", body })),
    listPlots: (siteId: string) => unwrap(client.request<Envelope<PlotResource[]>>(`/sites/${siteId}/plots`)),
    listMissionTeamCandidates: () => unwrap(client.request<Envelope<MissionTeamCandidate[]>>("/mission-team-candidates")),
    createPlot: (siteId: string, body: Omit<PlotResource, "plot_id" | "site_id" | "created_at" | "updated_at">) =>
      unwrap(client.request<Envelope<PlotResource>>(`/sites/${siteId}/plots`, { method: "POST", body })),
  };
}
