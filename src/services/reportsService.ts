import { governanceApi, type ReportResource } from "../api/governance";
import type { Report } from "../types";

const unavailable = (..._args: unknown[]) => Promise.reject(new Error("Under Construction: the Laravel report mutation endpoints are unavailable."));

function toEntity(row: ReportResource): Report {
  return {
    id: row.report_id,
    title: row.report_title,
    type: row.report_type,
    audience: "Not provided by the report listing endpoint",
    siteId: row.site_id,
    missionId: row.mission_id,
    status: row.report_status,
    generatedAt: row.created_at?.slice(0, 10) ?? "",
    formats: [],
    createdBy: row.generated_by ?? undefined,
    createdAt: row.created_at,
  };
}

export const reportsService = {
  async list(): Promise<Report[]> {
    return (await governanceApi.listReports({ per_page: 100 })).map(toEntity);
  },
  create: unavailable,
  update: unavailable,
  remove: unavailable,
};
