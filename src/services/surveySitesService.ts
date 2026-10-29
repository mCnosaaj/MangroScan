import { surveyPlanningApi, type SiteResource } from "../api/surveyPlanning";
import type { SurveySite } from "../types";
import type { Actor } from "./crudService";
import { queryClient } from "../lib/queryClient";
import { queryKeys, STALE_TIME } from "../lib/queryKeys";

function entity(site: SiteResource, boundaryCount = 0, plotCount = 0): SurveySite {
  return {
    id: site.site_id,
    code: site.site_code,
    name: site.site_name,
    barangay: site.barangay ?? "",
    city: site.city_municipality,
    province: site.province,
    areaHectares: Number(site.area_hectares ?? 0),
    environmentType: site.environment_type,
    boundaryDefined: boundaryCount > 0,
    monitoringPlots: plotCount,
    accessNotes: site.access_notes ?? "",
    accessPermission: "Not exposed by the current API",
    status: site.status,
    longitude: site.center_point?.coordinates[0],
    latitude: site.center_point?.coordinates[1],
    createdBy: site.created_by ?? undefined,
  };
}

export const surveySitesService = {
  async list(): Promise<SurveySite[]> {
    const sites = await queryClient.fetchQuery({
      queryKey: queryKeys.sites.list({ per_page: 100, include: "boundaries,plots" }),
      queryFn: () => surveyPlanningApi.listSites({ per_page: 100, include: "boundaries,plots" }),
      staleTime: STALE_TIME.REFERENCE,
    });
    return sites.map((site) => entity(site, site.boundaries?.length ?? 0, site.plots?.length ?? 0));
  },
  async create(site: SurveySite, actor: Actor): Promise<void> {
    if (!actor.id) throw new Error("An authenticated user is required.");
    if (site.status === "archived") throw new Error("New sites cannot be archived.");
    await surveyPlanningApi.createSite({
      site_code: site.code,
      site_name: site.name,
      province: site.province,
      city_municipality: site.city,
      barangay: site.barangay || undefined,
      area_hectares: site.areaHectares || undefined,
      environment_type: site.environmentType,
      access_notes: site.accessNotes || undefined,
      center_point: site.longitude !== undefined && site.latitude !== undefined
        ? { type: "Point", coordinates: [site.longitude, site.latitude] }
        : undefined,
    });
    await queryClient.invalidateQueries({ queryKey: queryKeys.sites.all });
  },
  async update(site: SurveySite, actor: Actor): Promise<void> {
    if (!actor.id) throw new Error("An authenticated user is required.");
    await surveyPlanningApi.replaceSite(site.id, {
      site_code: site.code,
      site_name: site.name,
      province: site.province,
      city_municipality: site.city,
      barangay: site.barangay || undefined,
      area_hectares: site.areaHectares || undefined,
      environment_type: site.environmentType,
      access_notes: site.accessNotes || undefined,
      center_point: site.longitude !== undefined && site.latitude !== undefined
        ? { type: "Point", coordinates: [site.longitude, site.latitude] }
        : undefined,
    });
    await queryClient.invalidateQueries({ queryKey: queryKeys.sites.all });
  },
  async remove(id: string): Promise<void> {
    await surveyPlanningApi.deleteSite(id);
    await queryClient.invalidateQueries({ queryKey: queryKeys.sites.all });
  },
};
