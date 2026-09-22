import type { DashboardSettings } from "../types";
import { apiClient } from "../api/client";

interface ApiEnvelope<T> {
  data: T;
  meta?: { request_id?: string };
}

export const settingsService = {
  async get(_userId: string): Promise<DashboardSettings | null> {
    try {
      const response = await apiClient.request<ApiEnvelope<DashboardSettings | null>>("/user/settings");
      return response.data ?? null;
    } catch {
      return null;
    }
  },

  async upsert(_userId: string, settings: DashboardSettings): Promise<void> {
    await apiClient.request<ApiEnvelope<DashboardSettings>>("/user/settings", {
      method: "PUT",
      body: settings,
    });
  },
};
