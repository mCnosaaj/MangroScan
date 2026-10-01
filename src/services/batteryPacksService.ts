import type { BatteryPack } from "../types";
import { hardwareApi } from "../api/hardware";
import type { Actor } from "./crudService";

export const batteryPacksService = {
  async list(): Promise<BatteryPack[]> {
    try {
      const items = await hardwareApi.listBatteries({ per_page: 100 });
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

  async create(pack: { serialNumber: string; batteryType?: string; capacityMah?: number; voltage?: number; status?: string }, actor: Actor): Promise<void> {
    if (!actor.id) throw new Error("An authenticated user is required.");
    await hardwareApi.createBattery({
      battery_code: pack.serialNumber,
      battery_type: pack.batteryType || "LiPo",
      capacity_mah: pack.capacityMah || 5000,
      voltage: pack.voltage || 22.2,
      status: pack.status || "available",
    });
  },

  async update(id: string, pack: Partial<{ serialNumber: string; batteryType: string; capacityMah: number; voltage: number; status: string }>, actor: Actor): Promise<void> {
    if (!actor.id) throw new Error("An authenticated user is required.");
    await hardwareApi.patchBattery(id, {
      battery_code: pack.serialNumber,
      battery_type: pack.batteryType,
      capacity_mah: pack.capacityMah,
      voltage: pack.voltage,
      status: pack.status,
    });
  },

  async remove(id: string): Promise<void> {
    await hardwareApi.deleteBattery(id);
  },
};
