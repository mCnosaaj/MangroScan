import { useQuery } from "@tanstack/react-query";
import { dashboardApi } from "../../api/dashboard";
import { queryKeys, STALE_TIME } from "../../lib/queryKeys";

export function useDashboardOverview(role?: string | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.dashboard.overview(role),
    queryFn: () => dashboardApi.overview(),
    staleTime: STALE_TIME.STANDARD,
    enabled,
  });
}

export function useMissionDashboard(missionId: string, enabled = Boolean(missionId)) {
  return useQuery({
    queryKey: [...queryKeys.dashboard.all, "mission", missionId],
    queryFn: () => dashboardApi.mission(missionId),
    staleTime: STALE_TIME.STANDARD,
    enabled: enabled && Boolean(missionId),
  });
}
