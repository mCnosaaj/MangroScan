import type { Point } from "geojson";
import { mediaApi, type MediaResource, type SensorDatasetResource } from "../api/media";
import { operationsApi, type FlightResource } from "../api/operations";
import type { CapturedAsset } from "../types";
import { formatLatLng, parseLatLng } from "../utils/geo";
import type { Actor } from "./crudService";

type DatasetType = SensorDatasetResource["dataset_type"];

export interface CapturedUploadInput {
  file: File;
  flightCode: string;
  entity: CapturedAsset["entity"];
  fileType: string;
  location: string;
  altitude?: number;
  resolution?: string;
  sensorId?: string;
  datasetType?: DatasetType;
}

const finalizedSensorDatasets = new Map<string, CapturedAsset>();

function formatBytes(bytes: number | null | undefined): string {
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

function pointFromLocation(location: string): Point | undefined {
  const coordinates = parseLatLng(location);
  return coordinates ? { type: "Point", coordinates: [coordinates[1], coordinates[0]] } : undefined;
}

function mediaEntity(item: MediaResource, flightCode: string): CapturedAsset {
  const coordinates = item.capture_location?.coordinates;
  const longitude = typeof coordinates?.[0] === "number" ? coordinates[0] : undefined;
  const latitude = typeof coordinates?.[1] === "number" ? coordinates[1] : undefined;
  return {
    id: item.media_asset_id,
    flightCode,
    entity: "media_assets",
    fileType: item.mime_type || item.file_type,
    fileName: item.file_name,
    size: formatBytes(item.file_size_bytes),
    uploadStatus: "uploaded",
    location: formatLatLng(latitude, longitude),
    latitude,
    longitude,
    altitude: typeof item.metadata?.altitude_m === "number" ? item.metadata.altitude_m : undefined,
    resolution: typeof item.metadata?.resolution === "string" ? item.metadata.resolution : undefined,
    qualityStatus: item.quality_status,
    createdBy: item.uploaded_by_user_id ?? undefined,
  };
}

function sensorEntity(item: SensorDatasetResource, flightCode: string, size?: number): CapturedAsset {
  return {
    id: item.sensor_dataset_id,
    flightCode,
    entity: "sensor_datasets",
    fileType: `${item.dataset_type} · ${item.file_format}`,
    fileName: item.file_name,
    size: formatBytes(size),
    uploadStatus: "uploaded",
    location: item.spatial_reference ?? "EPSG:4326",
    qualityStatus: "pending",
  };
}

async function visibleFlights(): Promise<FlightResource[]> {
  const missions = await operationsApi.listMissions({ per_page: 100 });
  return (await Promise.all(missions.map((mission) =>
    operationsApi.listFlights(mission.mission_id, { per_page: 100 })))).flat();
}

async function findFlightByCode(code: string): Promise<FlightResource> {
  const flight = (await visibleFlights()).find((item) => item.flight_code === code);
  if (!flight) throw new Error("Select a flight that is visible to the authenticated user.");
  return flight;
}

async function uploadBytes(uploadUrl: string | undefined, file: File): Promise<void> {
  if (!uploadUrl) throw new Error("The storage service did not issue a direct upload URL. Multipart upload sessions are not exposed by the current response.");
  const response = await fetch(uploadUrl, {
    method: "PUT",
    body: file,
    headers: file.type ? { "Content-Type": file.type } : undefined,
  });
  if (!response.ok) throw new Error(`Private storage rejected the file upload (HTTP ${response.status}).`);
}

function fileFormat(file: File): string {
  const extension = file.name.split(".").pop()?.trim();
  return extension ? extension.toUpperCase() : "BINARY";
}

export const capturedAssetsService = {
  async list(): Promise<CapturedAsset[]> {
    const flights = await visibleFlights();
    const mediaGroups = await Promise.all(flights.map(async (flight) => {
      const items = await mediaApi.listMedia(flight.flight_session_id, { per_page: 100 });
      return items.map((item) => mediaEntity(item, flight.flight_code));
    }));
    return [...mediaGroups.flat(), ...finalizedSensorDatasets.values()];
  },

  async upload(input: CapturedUploadInput, _actor?: Actor): Promise<{ id: string; failed: boolean; asset: CapturedAsset }> {
    const flight = await findFlightByCode(input.flightCode);
    if (input.entity === "photogrammetry_products") {
      throw new Error("Photogrammetry-product upload is not exposed by the Laravel API.");
    }

    if (input.entity === "media_assets") {
      const supportedMimeTypes = ["image/jpeg", "image/png", "image/tiff", "image/webp"];
      if (!supportedMimeTypes.includes(input.file.type)) {
        throw new Error("MEDIA-02 accepts JPEG, PNG, TIFF, or WebP files.");
      }
      const session = await mediaApi.initiateMediaUpload(flight.flight_session_id, {
        file_name: input.file.name,
        file_type: "image",
        mime_type: input.file.type,
        file_size_bytes: input.file.size,
        capture_location: pointFromLocation(input.location),
        metadata: {
          ...(input.altitude !== undefined ? { altitude_m: input.altitude } : {}),
          ...(input.resolution ? { resolution: input.resolution } : {}),
        },
      }, crypto.randomUUID());
      await uploadBytes(session.upload_url, input.file);
      const finalized = await mediaApi.finalizeMediaUpload(session.upload_id, {}, crypto.randomUUID());
      const asset = mediaEntity(finalized, flight.flight_code);
      return { id: asset.id, failed: false, asset };
    }

    if (!input.sensorId || !input.datasetType) throw new Error("Select a registered sensor and dataset type.");
    const session = await mediaApi.initiateSensorUpload(flight.flight_session_id, {
      file_name: input.file.name,
      dataset_type: input.datasetType,
      file_format: fileFormat(input.file),
      sensor_id: input.sensorId,
      file_size_bytes: input.file.size,
      spatial_reference: "EPSG:4326",
      metadata: input.altitude !== undefined ? { altitude_m: input.altitude } : undefined,
    }, crypto.randomUUID());
    await uploadBytes(session.upload_url, input.file);
    const finalized = await mediaApi.finalizeSensorUpload(session.upload_id, {}, crypto.randomUUID());
    const asset = sensorEntity(finalized, flight.flight_code, input.file.size);
    finalizedSensorDatasets.set(asset.id, asset);
    return { id: asset.id, failed: false, asset };
  },

  async updateQuality(id: string, qualityStatus: CapturedAsset["qualityStatus"], _actor?: Actor): Promise<void> {
    await mediaApi.updateMediaQuality(id, { quality_status: qualityStatus });
  },

  async remove(id: string): Promise<void> {
    await mediaApi.deleteMedia(id);
    finalizedSensorDatasets.delete(id);
  },

  async getSignedUrl(_path: string): Promise<null> {
    return null;
  },
};
