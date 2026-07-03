import { createCrudService } from "./crudService";
import type { Sensor } from "../types";

interface SensorRow {
  id: string;
  name: string;
  type: Sensor["type"];
  model: string;
  serial_number: string;
  status: string;
  calibration_status: string;
  last_calibrated: string;
  created_by: string | null;
}

const COLUMNS = "id, name, type, model, serial_number, status, calibration_status, last_calibrated, created_by";

function toEntity(row: SensorRow): Sensor {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    model: row.model,
    serialNumber: row.serial_number,
    status: row.status,
    calibrationStatus: row.calibration_status,
    lastCalibrated: row.last_calibrated,
    createdBy: row.created_by ?? undefined,
  };
}

function toRow(entity: Sensor): Record<string, unknown> {
  return {
    id: entity.id,
    name: entity.name,
    type: entity.type,
    model: entity.model,
    serial_number: entity.serialNumber,
    status: entity.status,
    calibration_status: entity.calibrationStatus,
    last_calibrated: entity.lastCalibrated,
  };
}

export const sensorsService = createCrudService<SensorRow, Sensor>({
  table: "sensors",
  columns: COLUMNS,
  toEntity,
  toRow,
  hasOwner: true,
  orderBy: "name",
});
