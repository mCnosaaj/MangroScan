import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { surveyPlanningApi, type BoundaryResource, type PlotResource, type SiteWrite } from "../../api/surveyPlanning";
import { queryKeys, STALE_TIME } from "../../lib/queryKeys";

export function useSites(query = { per_page: 100 }, enabled = true) {
  return useQuery({
    queryKey: queryKeys.sites.list(query),
    queryFn: () => surveyPlanningApi.listSites(query),
    staleTime: STALE_TIME.STATIC,
    enabled,
  });
}

export function useSite(siteId: string, enabled = Boolean(siteId)) {
  return useQuery({
    queryKey: queryKeys.sites.detail(siteId),
    queryFn: () => surveyPlanningApi.getSite(siteId),
    staleTime: STALE_TIME.STATIC,
    enabled: enabled && Boolean(siteId),
  });
}

export function useSiteBoundaries(siteId: string, enabled = Boolean(siteId)) {
  return useQuery({
    queryKey: queryKeys.sites.boundaries(siteId),
    queryFn: () => surveyPlanningApi.listBoundaries(siteId),
    staleTime: STALE_TIME.STATIC,
    enabled: enabled && Boolean(siteId),
  });
}

export function useSitePlots(siteId: string, enabled = Boolean(siteId)) {
  return useQuery({
    queryKey: queryKeys.sites.plots(siteId),
    queryFn: () => surveyPlanningApi.listPlots(siteId),
    staleTime: STALE_TIME.STATIC,
    enabled: enabled && Boolean(siteId),
  });
}

export function useMissionTeamCandidates(enabled = true) {
  return useQuery({
    queryKey: queryKeys.teamCandidates.list(),
    queryFn: () => surveyPlanningApi.listMissionTeamCandidates(),
    staleTime: STALE_TIME.REFERENCE,
    enabled,
  });
}

export function useSiteMutations() {
  const queryClient = useQueryClient();

  const createSite = useMutation({
    mutationFn: (body: SiteWrite) => surveyPlanningApi.createSite(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.sites.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.lookups.all });
    },
  });

  const updateSite = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<SiteWrite> }) => surveyPlanningApi.updateSite(id, body),
    onSuccess: (_data, { id }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.sites.detail(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.sites.lists() });
    },
  });

  const deleteSite = useMutation({
    mutationFn: (id: string) => surveyPlanningApi.deleteSite(id),
    onSuccess: (_data, id) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.sites.detail(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.sites.lists() });
    },
  });

  const createBoundary = useMutation({
    mutationFn: ({ siteId, body }: { siteId: string; body: Omit<BoundaryResource, "boundary_id" | "site_id" | "created_by" | "created_at" | "updated_at"> }) =>
      surveyPlanningApi.createBoundary(siteId, body),
    onSuccess: (_data, { siteId }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.sites.boundaries(siteId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.sites.detail(siteId) });
    },
  });

  const deleteBoundary = useMutation({
    mutationFn: ({ boundaryId }: { siteId: string; boundaryId: string }) =>
      surveyPlanningApi.deleteBoundary(boundaryId),
    onSuccess: (_data, { siteId }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.sites.boundaries(siteId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.sites.detail(siteId) });
    },
  });

  const createPlot = useMutation({
    mutationFn: ({ siteId, body }: { siteId: string; body: Omit<PlotResource, "plot_id" | "site_id" | "created_at" | "updated_at"> }) =>
      surveyPlanningApi.createPlot(siteId, body),
    onSuccess: (_data, { siteId }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.sites.plots(siteId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.sites.detail(siteId) });
    },
  });

  const deletePlot = useMutation({
    mutationFn: ({ plotId }: { siteId: string; plotId: string }) =>
      surveyPlanningApi.deletePlot(plotId),
    onSuccess: (_data, { siteId }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.sites.plots(siteId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.sites.detail(siteId) });
    },
  });

  return {
    createSite,
    updateSite,
    deleteSite,
    createBoundary,
    deleteBoundary,
    createPlot,
    deletePlot,
  };
}
