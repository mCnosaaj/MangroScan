import { supabase } from "./supabaseClient";

export interface AdminDashboardSnapshot {
  models: {
    active: number; deployed: number; undeployed: number;
    latestVersion: string | null; bestAccuracy: number | null;
    averageF1: number | null; missingMetrics: number;
  };
  datasets: {
    ready: number; review: number; blocked: number; approvedItems: number;
  };
  datasetRows: Array<{
    id: string; name: string; type: string; version: string; total: number;
    approved: number; pending: number; rejected: number; train: number;
    validation: number; test: number; unassigned: number; status: string;
  }>;
  modelRows: Array<{
    id: string; model: string; type: string; version: string; deployed: boolean;
    accuracy: number | null; precision: number | null; recall: number | null;
    f1: number | null; rmse: number | null; createdAt: string;
  }>;
  activity: Array<{
    id: string; at: string; actor: string; action: string; module: string; record: string;
  }>;
}

const empty: AdminDashboardSnapshot = {
  models: { active: 0, deployed: 0, undeployed: 0, latestVersion: null, bestAccuracy: null, averageF1: null, missingMetrics: 0 },
  datasets: { ready: 0, review: 0, blocked: 0, approvedItems: 0 },
  datasetRows: [], modelRows: [], activity: [],
};

export const adminDashboardService = {
  async load(): Promise<AdminDashboardSnapshot> {
    const { data, error } = await supabase.rpc("get_admin_dashboard_snapshot");
    if (error) throw error;
    const value = data as Partial<AdminDashboardSnapshot> | null;
    return {
      ...empty, ...value,
      models: { ...empty.models, ...value?.models },
      datasets: { ...empty.datasets, ...value?.datasets },
      datasetRows: value?.datasetRows ?? [],
      modelRows: value?.modelRows ?? [],
      activity: value?.activity ?? [],
    };
  },
};
