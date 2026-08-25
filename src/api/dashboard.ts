import { apiClient } from "./client";
import { createDashboardApi } from "./dashboardCore";

export const dashboardApi = createDashboardApi(apiClient);
export { createDashboardApi } from "./dashboardCore";
export type { DashboardAccuracyResource, DashboardMeasurementSummary, DashboardOverviewResource, MissionDashboardResource } from "./dashboardCore";
