import { supabase, isSupabaseConfigured } from "./supabaseClient";
import type { ExportedFileRecord } from "../types";

export interface CreateExportedFilePayload {
  reportId?: string;
  missionId?: string;
  exportType: "PDF" | "CSV" | "XLSX" | "GeoJSON" | "KML";
  fileName: string;
  storagePath: string;
  fileSizeBytes: number;
}

export const exportedFilesService = {
  async list(): Promise<ExportedFileRecord[]> {
    if (!isSupabaseConfigured) return [];
    const { data, error } = await supabase
      .from("exported_files")
      .select("export_id, report_id, mission_id, export_type, file_name, storage_path, file_size_bytes, exported_by, exported_at")
      .order("exported_at", { ascending: false });

    if (error) {
      console.warn("Could not list exported_files:", error.message);
      return [];
    }

    return (data || []).map((row) => ({
      id: row.export_id,
      reportId: row.report_id ?? undefined,
      missionId: row.mission_id ?? undefined,
      exportType: row.export_type as ExportedFileRecord["exportType"],
      fileName: row.file_name,
      storagePath: row.storage_path,
      fileSizeBytes: Number(row.file_size_bytes || 0),
      exportedBy: row.exported_by,
      exportedAt: row.exported_at,
    }));
  },

  async create(payload: CreateExportedFilePayload, actorUserId?: string): Promise<ExportedFileRecord | null> {
    if (!isSupabaseConfigured) {
      return {
        id: `EXP-${Date.now().toString().slice(-6)}`,
        reportId: payload.reportId,
        missionId: payload.missionId,
        exportType: payload.exportType,
        fileName: payload.fileName,
        storagePath: payload.storagePath,
        fileSizeBytes: payload.fileSizeBytes,
        exportedBy: actorUserId || "usr-current",
        exportedAt: new Date().toISOString(),
      };
    }

    const { data: user } = await supabase.auth.getUser();
    const userId = actorUserId || user?.user?.id;

    const row = {
      report_id: payload.reportId || null,
      mission_id: payload.missionId || null,
      export_type: payload.exportType,
      file_name: payload.fileName,
      storage_path: payload.storagePath,
      file_size_bytes: payload.fileSizeBytes,
      exported_by: userId || null,
    };

    const { data, error } = await supabase.from("exported_files").insert(row).select().single();

    if (error) {
      console.error("Failed to insert exported_files record:", error.message);
      return null;
    }

    return {
      id: data.export_id,
      reportId: data.report_id ?? undefined,
      missionId: data.mission_id ?? undefined,
      exportType: data.export_type,
      fileName: data.file_name,
      storagePath: data.storage_path,
      fileSizeBytes: Number(data.file_size_bytes || 0),
      exportedBy: data.exported_by,
      exportedAt: data.exported_at,
    };
  },

  async getSignedUrl(storagePath: string): Promise<string | null> {
    if (!isSupabaseConfigured || !storagePath || storagePath.startsWith("blob:") || storagePath.startsWith("data:")) {
      return storagePath || null;
    }

    try {
      const { data, error } = await supabase.storage.from("reports-exports").createSignedUrl(storagePath, 3600);
      if (error || !data?.signedUrl) {
        console.warn("Using direct fallback storage path for download:", error?.message);
        return storagePath;
      }
      return data.signedUrl;
    } catch {
      return storagePath;
    }
  },
};
