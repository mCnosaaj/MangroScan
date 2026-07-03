import { createCrudService } from "./crudService";
import type { Drone } from "../types";

interface DroneRow {
  id: string;
  name: string;
  model: string;
  serial_number: string;
  status: Drone["status"];
  battery: number;
  cycle_count: number;
  availability: string;
  calibration_status: string;
  sensors: string[];
  flight_hours: number;
  last_sync: string;
  created_by: string | null;
}

const COLUMNS =
  "id, name, model, serial_number, status, battery, cycle_count, availability, calibration_status, sensors, flight_hours, last_sync, created_by";

function toEntity(row: DroneRow): Drone {
  return {
    id: row.id,
    name: row.name,
    model: row.model,
    serialNumber: row.serial_number,
    status: row.status,
    battery: row.battery,
    cycleCount: row.cycle_count,
    availability: row.availability,
    calibrationStatus: row.calibration_status,
    sensors: row.sensors,
    flightHours: row.flight_hours,
    lastSync: row.last_sync,
    createdBy: row.created_by ?? undefined,
  };
}

function toRow(entity: Drone): Record<string, unknown> {
  return {
    id: entity.id,
    name: entity.name,
    model: entity.model,
    serial_number: entity.serialNumber,
    status: entity.status,
    battery: entity.battery,
    cycle_count: entity.cycleCount,
    availability: entity.availability,
    calibration_status: entity.calibrationStatus,
    sensors: entity.sensors,
    flight_hours: entity.flightHours,
    last_sync: entity.lastSync,
  };
}

export const dronesService = createCrudService<DroneRow, Drone>({
  table: "drones",
  columns: COLUMNS,
  toEntity,
  toRow,
  hasOwner: true,
  orderBy: "name",
});
