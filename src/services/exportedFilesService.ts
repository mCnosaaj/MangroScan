import type { ExportedFileRecord } from "../types";

export interface CreateExportedFilePayload {
  reportId?: string;
  missionId?: string;
  exportType: "PDF" | "CSV" | "XLSX" | "GeoJSON" | "KML";
  fileName: string;
  storagePath: string;
  fileSizeBytes: number;
}

const unavailable = async (..._args: unknown[]): Promise<never> => {
  throw new Error("Under Construction: exported-file and download endpoints are unavailable.");
};

export const exportedFilesService = {
  async list(): Promise<ExportedFileRecord[]> { return []; },
  create: unavailable,
  getSignedUrl: unavailable,
};
