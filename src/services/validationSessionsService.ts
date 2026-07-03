import { createCrudService } from "./crudService";
import type { ValidationSession } from "../types";

interface ValidationSessionRow {
  id: string;
  site: string;
  mission_code: string;
  plot: string;
  validated_by: string;
  method: string;
  date: string;
  ground_truth_records: number;
  matched: number;
  false_positive: number;
  false_negative: number;
  corrected: number;
  status: string;
  created_by: string | null;
}

const COLUMNS =
  "id, site, mission_code, plot, validated_by, method, date, ground_truth_records, matched, false_positive, false_negative, corrected, status, created_by";

function toEntity(row: ValidationSessionRow): ValidationSession {
  return {
    id: row.id,
    site: row.site,
    missionCode: row.mission_code,
    plot: row.plot,
    validatedBy: row.validated_by,
    method: row.method,
    date: row.date,
    groundTruthRecords: row.ground_truth_records,
    matched: row.matched,
    falsePositive: row.false_positive,
    falseNegative: row.false_negative,
    corrected: row.corrected,
    status: row.status,
    createdBy: row.created_by ?? undefined,
  };
}

function toRow(entity: ValidationSession): Record<string, unknown> {
  return {
    id: entity.id,
    site: entity.site,
    mission_code: entity.missionCode,
    plot: entity.plot,
    validated_by: entity.validatedBy,
    method: entity.method,
    date: entity.date,
    ground_truth_records: entity.groundTruthRecords,
    matched: entity.matched,
    false_positive: entity.falsePositive,
    false_negative: entity.falseNegative,
    corrected: entity.corrected,
    status: entity.status,
  };
}

export const validationSessionsService = createCrudService<ValidationSessionRow, ValidationSession>({
  table: "validation_sessions",
  columns: COLUMNS,
  toEntity,
  toRow,
  hasOwner: true,
  orderBy: "date",
});
