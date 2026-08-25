import { governanceApi, type ReportResource } from "../api/governance";
import type { Report } from "../types";

function toEntity(row: ReportResource): Report {
  return {
    id: row.report_id,
    title: row.report_title,
    type: row.report_type,
    audience: row.audience ?? "",
    siteId: row.site_id,
    missionId: row.mission_id,
    status: row.report_status,
    interpretation: row.interpretation ?? undefined,
    limitations: row.limitations ?? undefined,
    recommendations: row.recommendations ?? undefined,
    generatedAt: row.report_status === "generated" || row.report_status === "approved" ? row.updated_at.slice(0, 10) : "",
    formats: row.formats ?? [],
    createdBy: row.generated_by ?? undefined,
    createdAt: row.created_at,
  };
}

export const reportsService = {
  async list(): Promise<Report[]> {
    return (await governanceApi.listReports({ per_page: 100 })).map(toEntity);
  },
  async create(report: Report, _actor?: unknown): Promise<void> {
    if (!report.missionId || !report.siteId) throw new Error("A mission and site are required to create a report draft.");
    await governanceApi.createReport({ mission_id: report.missionId, site_id: report.siteId, report_title: report.title, report_type: report.type as ReportResource["report_type"], audience: report.audience || null, interpretation: report.interpretation || null, limitations: report.limitations || null, recommendations: report.recommendations || null, formats: report.formats as ReportResource["formats"] });
  },
  async update(report: Report, _actor?: unknown): Promise<void> {
    await governanceApi.updateReport(report.id, { report_title: report.title, report_type: report.type as ReportResource["report_type"], audience: report.audience || null, interpretation: report.interpretation || null, limitations: report.limitations || null, recommendations: report.recommendations || null, formats: report.formats as ReportResource["formats"] });
  },
  async remove(id: string, _actor?: unknown): Promise<void> { await governanceApi.updateReport(id, { report_status: "archived" }); },
};
