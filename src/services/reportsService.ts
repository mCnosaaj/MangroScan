import { createCrudService } from "./crudService";
import type { Report } from "../types";

interface ReportRow {
  id: string;
  organization_id?: string;
  site_id?: string | null;
  mission_id?: string | null;
  title: string;
  report_type: string;
  audience?: string | null;
  status: string;
  flight_ids?: string[] | null;
  sections?: string[] | null;
  maps_charts?: string[] | null;
  interpretation?: string | null;
  limitations?: string | null;
  recommendations?: string | null;
  completeness_score?: number | null;
  completeness_details?: Record<string, unknown> | null;
  formats?: string[] | null;
  generated_by?: string | null;
  generated_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  mission_code?: string | null;
}

const COLUMNS =
  "id, organization_id, site_id, mission_id, title, report_type, audience, status, flight_ids, sections, maps_charts, interpretation, limitations, recommendations, completeness_score, completeness_details, formats, generated_by, generated_at, created_at, updated_at";

function toEntity(row: ReportRow): Report {
  return {
    id: row.id,
    title: row.title,
    type: row.report_type,
    audience: row.audience || "Prepared for LGU/DENR review",
    siteId: row.site_id ?? undefined,
    missionId: row.mission_id ?? undefined,
    missionCode: row.mission_code ?? undefined,
    flightIds: Array.isArray(row.flight_ids) ? row.flight_ids : [],
    sections: Array.isArray(row.sections) ? row.sections : [],
    mapsCharts: Array.isArray(row.maps_charts) ? row.maps_charts : [],
    interpretation: row.interpretation ?? "",
    limitations: row.limitations ?? "",
    recommendations: row.recommendations ?? "",
    status: row.status || "draft",
    completenessScore: typeof row.completeness_score === "number" ? row.completeness_score : 100,
    completenessDetails: Array.isArray(row.completeness_details) ? row.completeness_details : [],
    generatedAt: row.generated_at ? row.generated_at.slice(0, 10) : new Date().toISOString().slice(0, 10),
    formats: Array.isArray(row.formats) ? row.formats : ["PDF", "CSV", "XLSX", "GeoJSON", "KML"],
    createdBy: row.generated_by ?? undefined,
    createdAt: row.created_at ?? undefined,
  };
}

function toRow(entity: Report): Record<string, unknown> {
  return {
    id: entity.id,
    site_id: entity.siteId || null,
    mission_id: entity.missionId || null,
    title: entity.title,
    report_type: entity.type,
    audience: entity.audience || "Prepared for LGU/DENR review",
    status: entity.status || "draft",
    flight_ids: entity.flightIds || [],
    sections: entity.sections || [],
    maps_charts: entity.mapsCharts || [],
    interpretation: entity.interpretation || null,
    limitations: entity.limitations || null,
    recommendations: entity.recommendations || null,
    completeness_score: entity.completenessScore ?? 100,
    completeness_details: entity.completenessDetails || [],
    formats: entity.formats || ["PDF", "CSV", "XLSX", "GeoJSON", "KML"],
    generated_at: entity.generatedAt || new Date().toISOString(),
  };
}

export const reportsService = createCrudService<ReportRow, Report>({
  table: "reports",
  columns: COLUMNS,
  toEntity,
  toRow,
  hasOwner: true,
  orderBy: "created_at",
});
