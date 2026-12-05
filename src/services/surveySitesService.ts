import { surveyPlanningApi, type SiteResource } from "../api/surveyPlanning";
import type { SurveySite } from "../types";
import type { Actor } from "./crudService";
import { queryClient } from "../lib/queryClient";
import { queryKeys, STALE_TIME } from "../lib/queryKeys";

function isSurveySite(site: unknown): site is SurveySite {
  return typeof site === "object" && site !== null && "id" in site && !("site_id" in site);
}

function entity(site: SiteResource | SurveySite, boundaryCount = 0, plotCount = 0): SurveySite {
  if (isSurveySite(site)) {
    return site;
  }
  const raw = site as SiteResource;
  return {
    id: raw.site_id,
    code: raw.site_code,
    name: raw.site_name,
    barangay: raw.barangay ?? "",
    city: raw.city_municipality,
    province: raw.province,
    areaHectares: Number(raw.area_hectares ?? 0),
    environmentType: raw.environment_type,
    boundaryDefined: boundaryCount > 0,
    monitoringPlots: plotCount,
    accessNotes: raw.access_notes ?? "",
    accessPermission: "Not exposed by the current API",
    status: raw.status,
    longitude: raw.center_point?.coordinates?.[0],
    latitude: raw.center_point?.coordinates?.[1],
    createdBy: raw.created_by ?? undefined,
  };
}

export const surveySitesService = {
  async list(): Promise<SurveySite[]> {
    const rawSites = await queryClient.fetchQuery({
      queryKey: queryKeys.sites.list({ per_page: 100, include: "boundaries,plots" }),
      queryFn: () => surveyPlanningApi.listSites({ per_page: 100, include: "boundaries,plots" }),
      staleTime: STALE_TIME.REFERENCE,
    });
    const siteArray = Array.isArray(rawSites)
      ? rawSites as Array<SiteResource | SurveySite>
      : ((rawSites as { data?: Array<SiteResource | SurveySite> }).data ?? []);
    return siteArray.map((site) => {
      if (isSurveySite(site)) {
        return entity(site);
      }
      return entity(site, (site as SiteResource).boundaries?.length ?? 0, (site as SiteResource).plots?.length ?? 0);
    });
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
