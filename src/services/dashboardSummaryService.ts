import { dashboardApi, type DashboardOverviewResource } from "../api/dashboard";

export type RoleDashboardSummary = DashboardOverviewResource;

export function createRoleDashboardSummaryLoader(
  request: () => Promise<RoleDashboardSummary>,
) {
  let pending: Promise<RoleDashboardSummary> | null = null;

  return () => {
    if (!pending) {
      pending = request().finally(() => { pending = null; });
    }
    return pending;
  };
}

export const getRoleDashboardSummary = createRoleDashboardSummaryLoader(
  () => dashboardApi.overview(),
);
