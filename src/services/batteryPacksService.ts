import type { BatteryPack } from "../types";
import { hardwareApi } from "../api/hardware";

export const batteryPacksService = {
  async list(): Promise<BatteryPack[]> {
    try {
      const items = await hardwareApi.listBatteries();
      return items.map((b) => ({
        id: b.battery_id,
        serialNumber: b.battery_code,
        percentage: 100,
        cycleCount: 0,
        health: 100,
        status: b.status,
        lastUsed: b.updated_at ?? b.created_at ?? "",
      }));
    } catch {
      return [];
    }
  },
};

