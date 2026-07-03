import { createCrudService } from "./crudService";
import type { Report } from "../types";

interface ReportRow {
  id: string;
  title: string;
  type: string;
  audience: string;
  mission_code: string;
  status: string;
  generated_at: string;
  formats: string[];
  created_by: string | null;
}

const COLUMNS = "id, title, type, audience, mission_code, status, generated_at, formats, created_by";

function toEntity(row: ReportRow): Report {
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    audience: row.audience,
    missionCode: row.mission_code,
    status: row.status,
    generatedAt: row.generated_at,
    formats: row.formats,
    createdBy: row.created_by ?? undefined,
  };
}

function toRow(entity: Report): Record<string, unknown> {
  return {
    id: entity.id,
    title: entity.title,
    type: entity.type,
    audience: entity.audience,
    mission_code: entity.missionCode,
    status: entity.status,
    generated_at: entity.generatedAt,
    formats: entity.formats,
  };
}

export const reportsService = createCrudService<ReportRow, Report>({
  table: "reports",
  columns: COLUMNS,
  toEntity,
  toRow,
  hasOwner: true,
  orderBy: "generated_at",
});
