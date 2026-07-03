import { createCrudService } from "./crudService";
import type { BatteryPack } from "../types";

interface BatteryPackRow {
  id: string;
  serial_number: string;
  percentage: number;
  cycle_count: number;
  health: number;
  status: string;
  last_used: string;
  created_by: string | null;
}

const COLUMNS = "id, serial_number, percentage, cycle_count, health, status, last_used, created_by";

function toEntity(row: BatteryPackRow): BatteryPack {
  return {
    id: row.id,
    serialNumber: row.serial_number,
    percentage: row.percentage,
    cycleCount: row.cycle_count,
    health: row.health,
    status: row.status,
    lastUsed: row.last_used,
    createdBy: row.created_by ?? undefined,
  };
}

function toRow(entity: BatteryPack): Record<string, unknown> {
  return {
    id: entity.id,
    serial_number: entity.serialNumber,
    percentage: entity.percentage,
    cycle_count: entity.cycleCount,
    health: entity.health,
    status: entity.status,
    last_used: entity.lastUsed,
  };
}

export const batteryPacksService = createCrudService<BatteryPackRow, BatteryPack>({
  table: "battery_packs",
  columns: COLUMNS,
  toEntity,
  toRow,
  hasOwner: true,
  orderBy: "id",
});
