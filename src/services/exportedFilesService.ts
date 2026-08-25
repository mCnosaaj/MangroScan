import type { ExportedFileRecord } from "../types";
import { governanceApi, type ExportedFileResource } from "../api/governance";

export interface CreateExportedFilePayload {
  reportId?: string;
  missionId?: string;
  exportType: "PDF" | "CSV" | "XLSX" | "GeoJSON" | "KML";
  fileName: string;
  storagePath: string;
  fileSizeBytes: number;
}

const idempotencyKey = (reportId: string, format: string) => `web-${reportId}-${format}-${globalThis.crypto?.randomUUID?.() ?? Date.now()}`.slice(0, 100);
const toEntity = (item: ExportedFileResource): ExportedFileRecord => ({ id: item.export_file_id, reportId: item.report_id, missionId: item.mission_id, exportType: item.export_type === "geojson" ? "GeoJSON" : item.export_type === "kml" ? "KML" : item.export_type.toUpperCase() as "CSV" | "XLSX", fileName: item.file_name, storagePath: "", fileSizeBytes: item.file_size_bytes, exportedBy: item.exported_by, exportedAt: item.exported_at });

export const exportedFilesService = {
  async list(): Promise<ExportedFileRecord[]> { return (await governanceApi.listExportedFiles({ page: 1 })).map(toEntity); },
  async create(payload: CreateExportedFilePayload, _actor?: unknown): Promise<null> {
    if (!payload.reportId || payload.exportType === "PDF") throw new Error("Queue PDF generation through the report generation workflow.");
    const format = payload.exportType.toLowerCase() as ExportedFileResource["export_type"];
    await governanceApi.createExport(payload.reportId, { format }, idempotencyKey(payload.reportId, format));
    return null;
  },
  async getSignedUrl(exportFileId: string): Promise<string> { return (await governanceApi.downloadExport(exportFileId)).url; },
};
