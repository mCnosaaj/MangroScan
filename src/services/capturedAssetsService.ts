import { auditService } from "./auditService";
import { supabase } from "./supabaseClient";
import type { Actor } from "./crudService";
import type { CapturedAsset } from "../types";
import { formatLatLng, parseLatLng } from "../utils/geo";

export const CAPTURED_ASSETS_BUCKET = "captured-assets";

interface CapturedAssetRow {
  id: string;
  flight_code: string;
  entity: CapturedAsset["entity"];
  file_type: string;
  file_name: string;
  storage_path: string | null;
  size_bytes: number | null;
  upload_status: CapturedAsset["uploadStatus"];
  location: string;
  latitude: number | null;
  longitude: number | null;
  altitude: number | null;
  resolution: string | null;
  quality_status: CapturedAsset["qualityStatus"];
  created_by: string | null;
}

const COLUMNS =
  "id, flight_code, entity, file_type, file_name, storage_path, size_bytes, upload_status, location, latitude, longitude, altitude, resolution, quality_status, created_by";

function formatBytes(bytes: number | null): string {
  if (!bytes) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(1)} ${units[unitIndex]}`;
}

function toEntity(row: CapturedAssetRow): CapturedAsset {
  const parsedLocation = parseLatLng(row.location);
  const latitude = row.latitude ?? parsedLocation?.[0];
  const longitude = row.longitude ?? parsedLocation?.[1];
  return {
    id: row.id,
    flightCode: row.flight_code,
    entity: row.entity,
    fileType: row.file_type,
    fileName: row.file_name,
    storagePath: row.storage_path ?? undefined,
    size: formatBytes(row.size_bytes),
    uploadStatus: row.upload_status,
    location: row.location || formatLatLng(latitude, longitude),
    latitude,
    longitude,
    altitude: row.altitude ?? undefined,
    resolution: row.resolution ?? undefined,
    qualityStatus: row.quality_status,
    createdBy: row.created_by ?? undefined,
  };
}

function sanitizeFileName(fileName: string): string {
  return fileName.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "") || "dataset";
}

export const capturedAssetsService = {
  async list(): Promise<CapturedAsset[]> {
    const { data, error } = await supabase.from("captured_assets").select(COLUMNS).order("id", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(toEntity);
  },

  async upload(
    input: {
      file: File;
      flightCode: string;
      entity: CapturedAsset["entity"];
      fileType: string;
      location: string;
      altitude?: number;
      resolution?: string;
    },
    actor: Actor,
  ): Promise<{ id: string; failed: boolean; asset?: CapturedAsset }> {
    const parsedLocation = parseLatLng(input.location);
    const path = `${input.entity}/${input.flightCode || "unassigned"}/${crypto.randomUUID()}-${sanitizeFileName(input.file.name)}`;
    const { data: inserted, error: insertError } = await supabase
      .from("captured_assets")
      .insert({
        flight_code: input.flightCode,
        entity: input.entity,
        file_type: input.fileType,
        file_name: input.file.name,
        storage_path: path,
        size_bytes: input.file.size,
        upload_status: "uploading",
        location: input.location,
        latitude: parsedLocation?.[0] ?? null,
        longitude: parsedLocation?.[1] ?? null,
        altitude: input.altitude ?? null,
        resolution: input.resolution ?? null,
        quality_status: "pending",
        created_by: actor.id ?? null,
      })
      .select("id")
      .single();
    if (insertError) throw insertError;

    const { error: uploadError } = await supabase.storage.from(CAPTURED_ASSETS_BUCKET).upload(path, input.file);
    await supabase
      .from("captured_assets")
      .update({ upload_status: uploadError ? "failed" : "uploaded" })
      .eq("id", inserted.id);
    const { data: assetRow } = await supabase
      .from("captured_assets")
      .select(COLUMNS)
      .eq("id", inserted.id)
      .maybeSingle();
    await auditService.log(
      "captured_assets",
      "create",
      input.file.name,
      actor.name,
      uploadError ? "Upload failed" : "Uploaded dataset",
    );
    return { id: inserted.id, failed: Boolean(uploadError), asset: assetRow ? toEntity(assetRow as CapturedAssetRow) : undefined };
  },

  async retryUpload(asset: CapturedAsset, file: File, actor: Actor): Promise<{ failed: boolean }> {
    if (!asset.storagePath) throw new Error("No storage path recorded for this asset -- start a new upload instead.");
    const { error: uploadError } = await supabase.storage
      .from(CAPTURED_ASSETS_BUCKET)
      .upload(asset.storagePath, file, { upsert: true });
    await supabase
      .from("captured_assets")
      .update({ upload_status: uploadError ? "failed" : "uploaded" })
      .eq("id", asset.id);
    await auditService.log(
      "captured_assets",
      "update",
      asset.fileName,
      actor.name,
      uploadError ? "Retry failed" : "Retry succeeded",
    );
    return { failed: Boolean(uploadError) };
  },

  async updateQuality(id: string, qualityStatus: CapturedAsset["qualityStatus"], actor: Actor): Promise<void> {
    const { error } = await supabase.from("captured_assets").update({ quality_status: qualityStatus }).eq("id", id);
    if (error) throw error;
    await auditService.log("captured_assets", "update", id, actor.name, `Quality marked ${qualityStatus}`);
  },

  async getSignedUrl(path: string): Promise<string | null> {
    const { data } = await supabase.storage.from(CAPTURED_ASSETS_BUCKET).createSignedUrl(path, 600);
    return data?.signedUrl ?? null;
  },
};
