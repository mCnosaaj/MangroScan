import { useQuery } from "@tanstack/react-query";
import { resultsApi } from "../../api/results";
import type { ApiQuery } from "../../api/client";
import { queryKeys, STALE_TIME } from "../../lib/queryKeys";

export function useTreeObservations(query: ApiQuery = { per_page: 100 }, enabled = true) {
  return useQuery({
    queryKey: queryKeys.treeObservations.list(query),
    queryFn: () => resultsApi.listTrees(query),
    staleTime: STALE_TIME.STANDARD,
    enabled,
  });
}

export function useTreeObservation(treeId: string, enabled = Boolean(treeId)) {
  return useQuery({
    queryKey: queryKeys.treeObservations.detail(treeId),
    queryFn: () => resultsApi.getTree(treeId),
    staleTime: STALE_TIME.STANDARD,
    enabled: enabled && Boolean(treeId),
  });
}

export function useTreeGeoJson(missionId: string, enabled = Boolean(missionId)) {
  return useQuery({
    queryKey: queryKeys.treeObservations.geoJson(missionId),
    queryFn: () => resultsApi.getTreeGeoJson(missionId),
    staleTime: STALE_TIME.STANDARD,
    enabled: enabled && Boolean(missionId),
  });
}

export function useTreeCounts(missionId: string, enabled = Boolean(missionId)) {
  return useQuery({
    queryKey: [...queryKeys.treeObservations.all, "counts", missionId],
    queryFn: () => resultsApi.getTreeCounts(missionId),
    staleTime: STALE_TIME.STANDARD,
    enabled: enabled && Boolean(missionId),
  });
}
