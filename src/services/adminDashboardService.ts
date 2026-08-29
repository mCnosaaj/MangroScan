import { aiApi, type AiOverviewResource } from "../api/ai";

export type AdminDashboardSnapshot = AiOverviewResource;

let dashboardRequest: Promise<AdminDashboardSnapshot> | null = null;

export const adminDashboardService = {
  load: (): Promise<AdminDashboardSnapshot> => {
    if (!dashboardRequest) {
      dashboardRequest = aiApi.getServiceOverview()
        .finally(() => { dashboardRequest = null; });
    }
    return dashboardRequest;
  },
};
