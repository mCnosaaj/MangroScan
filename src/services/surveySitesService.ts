import { surveyPlanningApi, type SiteResource } from "../api/surveyPlanning";
import type { SurveySite } from "../types";
import type { Actor } from "./crudService";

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
    const sites = await surveyPlanningApi.listSites({ per_page: 100 });
    return Promise.all(sites.map(async (site) => {
      const [boundaries, plots] = await Promise.all([
        surveyPlanningApi.listBoundaries(site.site_id),
        surveyPlanningApi.listPlots(site.site_id),
      ]);
      return entity(site, boundaries.length, plots.length);
    }));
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
  },
  async remove(id: string): Promise<void> {
    await surveyPlanningApi.deleteSite(id);
  },
};
