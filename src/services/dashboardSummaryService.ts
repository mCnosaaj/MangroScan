import { dashboardApi, type DashboardOverviewResource } from "../api/dashboard";

export type RoleDashboardSummary = DashboardOverviewResource;

export async function getRoleDashboardSummary(): Promise<RoleDashboardSummary> {
  return dashboardApi.overview();
}
