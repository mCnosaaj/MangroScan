import type { DashboardSettings } from "../types";

export const settingsService = {
  async get(_userId: string): Promise<DashboardSettings | null> {
    return null;
  },

  async upsert(_userId: string, _settings: DashboardSettings): Promise<void> {
    throw new Error("SET-01..02 are under construction in the Laravel API.");
  },
};
