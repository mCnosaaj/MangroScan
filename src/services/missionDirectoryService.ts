import { operationsApi, type MissionResource } from "../api/operations";
import { surveyPlanningApi } from "../api/surveyPlanning";
import type { PermissionCode } from "../lib/authz";
import { queryClient } from "../lib/queryClient";
import { queryKeys, STALE_TIME } from "../lib/queryKeys";

export interface MissionDirectoryRow extends MissionResource {
  site_name: string | null;
}

export interface MissionDirectoryResult {
  rows: MissionDirectoryRow[];
  siteLookup: "loaded" | "not_authorized" | "unavailable";
}

interface MissionDirectoryDependencies {
  listMissions: () => Promise<MissionResource[]>;
  listSites: () => Promise<Array<{ site_id: string; site_name: string }>>;
}

export function createMissionDirectoryLoader(dependencies: MissionDirectoryDependencies) {
  const pending = new Map<string, Promise<MissionDirectoryResult>>();

  return (permissions: readonly PermissionCode[]) => {
    const canReadSites = permissions.includes("sites.read");
    const key = canReadSites ? "with-sites" : "missions-only";
    const existing = pending.get(key);
    if (existing) return existing;

    const request = dependencies.listMissions().then(async (missions) => {
      if (missions.length > 0 && "site_name" in (missions[0] as object)) {
        return {
          rows: missions.map((mission) => ({
            ...mission,
            site_name: (mission as unknown as { site_name?: string }).site_name ?? null,
          })),
          siteLookup: "loaded" as const,
        };
      }

      if (!canReadSites) {
        return {
          rows: missions.map((mission) => ({ ...mission, site_name: null })),
          siteLookup: "not_authorized" as const,
        };
      }

      try {
        const sites = await dependencies.listSites();
        const names = new Map(sites.map((site) => [site.site_id, site.site_name]));
        return {
          rows: missions.map((mission) => ({ ...mission, site_name: names.get(mission.site_id) ?? null })),
          siteLookup: "loaded" as const,
        };
      } catch {
        return {
          rows: missions.map((mission) => ({ ...mission, site_name: null })),
          siteLookup: "unavailable" as const,
        };
      }
    }).finally(() => { pending.delete(key); });

    pending.set(key, request);
    return request;
  };
}

export const loadMissionDirectory = createMissionDirectoryLoader({
  listMissions: () => queryClient.fetchQuery({
    queryKey: queryKeys.missions.list({ per_page: 100, include: "site" }),
    queryFn: () => operationsApi.listMissions({ per_page: 100, include: "site" }),
    staleTime: STALE_TIME.STANDARD,
  }),
  listSites: () => queryClient.fetchQuery({
    queryKey: queryKeys.sites.list({ per_page: 100 }),
    queryFn: () => surveyPlanningApi.listSites({ per_page: 100 }),
    staleTime: STALE_TIME.REFERENCE,
  }),
});
