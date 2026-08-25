export interface AdminDashboardSnapshot {
  models: { active: number; deployed: number; undeployed: number; latestVersion: string | null; bestAccuracy: number | null; averageF1: number | null; missingMetrics: number };
  datasets: { ready: number; review: number; blocked: number; approvedItems: number };
  datasetRows: Array<{ id: string; name: string; type: string; version: string; total: number; approved: number; pending: number; rejected: number; train: number; validation: number; test: number; unassigned: number; status: string }>;
  modelRows: Array<{ id: string; model: string; type: string; version: string; deployed: boolean; accuracy: number | null; precision: number | null; recall: number | null; f1: number | null; rmse: number | null; createdAt: string }>;
  activity: Array<{ id: string; at: string; actor: string; action: string; module: string; record: string }>;
}

export const adminDashboardService = {
  async load(): Promise<AdminDashboardSnapshot> {
    throw new Error("The administration health aggregate is not part of DASH-02; use mission-scoped analytics for canonical result evidence.");
  },
};
