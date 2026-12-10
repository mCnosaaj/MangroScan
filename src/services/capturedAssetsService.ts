import type { Point } from "geojson";
import { mediaApi, type MediaResource, type SensorDatasetResource } from "../api/media";
import { operationsApi, type FlightResource } from "../api/operations";
import type { CapturedAsset } from "../types";
import { formatLatLng, parseLatLng } from "../utils/geo";
import { imageMimeType, unsupportedImageType } from "../utils/imageUpload";
import { isVideoFile, parseSrtContent } from "../utils/srtParser";
import { generateUuid } from "../utils/uuid";
import type { Actor } from "./crudService";

type DatasetType = SensorDatasetResource["dataset_type"];

export interface CapturedUploadInput {
  file: File;
  flightCode: string;
  flightSessionId?: string;
  entity: CapturedAsset["entity"];
  fileType: string;
  location: string;
  altitude?: number;
  resolution?: string;
  sensorId?: string;
  datasetType?: DatasetType;
  srtFile?: File;
  imageOnly?: boolean;
  onProgress?: (percent: number) => void;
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
    altitude: typeof item.metadata?.altitude_m === "number"
      ? item.metadata.altitude_m
      : typeof item.metadata?.altitude_meters === "number"
        ? item.metadata.altitude_meters
        : undefined,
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
    size: formatBytes(item.file_size_bytes ?? size),
    uploadStatus: "uploaded",
    location: item.spatial_reference ?? "EPSG:4326",
    qualityStatus: (item.quality_status as CapturedAsset["qualityStatus"]) ?? "pending",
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

function normalizeUploadUrl(uploadUrl: string): string {
  try {
    const parsed = new URL(uploadUrl);
    // If uploadUrl contains a LAN IP or localhost, ensure it targets the same host as the API client
    const configuredApi = (import.meta.env?.VITE_API_BASE_URL ?? "").trim();
    if (configuredApi) {
      const parsedApi = new URL(configuredApi);
      if (parsedApi.hostname === "127.0.0.1" || parsedApi.hostname === "localhost") {
        parsed.protocol = parsedApi.protocol;
        parsed.hostname = parsedApi.hostname;
        parsed.port = parsedApi.port;
        return parsed.toString();
      }
    }
  } catch {
    // If URL parsing fails, return uploadUrl as-is
  }
  return uploadUrl;
}

const CHUNK_UPLOAD_THRESHOLD_BYTES = 16 * 1024 * 1024;
const CHUNK_UPLOAD_SIZE_BYTES = 16 * 1024 * 1024;

function sendUploadRequest(
  uploadUrl: string,
  body: Blob,
  contentType: string,
  headers: Record<string, string>,
  onLoaded: (loadedBytes: number) => void,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    if (contentType) {
      xhr.setRequestHeader("Content-Type", contentType);
    }
    for (const [key, val] of Object.entries(headers)) {
      xhr.setRequestHeader(key, val);
    }

    if (xhr.upload) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          onLoaded(event.loaded);
        }
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onLoaded(body.size);
        resolve();
      } else {
        reject(
          new Error(
            `Private storage rejected the file upload (HTTP ${xhr.status})${
              xhr.responseText && xhr.getResponseHeader("content-type")?.includes("application/json")
                ? `: ${xhr.responseText.slice(0, 240)}`
                : ""
            }`,
          ),
        );
      }
    };

    xhr.onerror = () => reject(new Error("Network error during file upload to storage target."));
    xhr.ontimeout = () => reject(new Error("File upload to storage target timed out."));
    xhr.send(body);
  });
}

async function uploadBytes(
  rawUploadUrl: string | undefined,
  file: File,
  onProgress?: (percent: number) => void
): Promise<void> {
  if (!rawUploadUrl) {
    throw new Error(
      "The storage service did not issue a direct upload URL. Multipart upload sessions are not exposed by the current response."
    );
  }
  const uploadUrl = normalizeUploadUrl(rawUploadUrl);
  const contentType = file.type || "application/octet-stream";

  if (file.size <= CHUNK_UPLOAD_THRESHOLD_BYTES) {
    await sendUploadRequest(uploadUrl, file, contentType, {}, (loaded) => {
      if (onProgress && file.size > 0) {
        onProgress(Math.min(99, Math.max(0, Math.round((loaded / file.size) * 100))));
      }
    });
    onProgress?.(100);
    return;
  }

  for (let start = 0; start < file.size; start += CHUNK_UPLOAD_SIZE_BYTES) {
    const end = Math.min(file.size, start + CHUNK_UPLOAD_SIZE_BYTES);
    const slice = file.slice(start, end);
    await sendUploadRequest(
      uploadUrl,
      slice,
      "application/octet-stream",
      { "Content-Range": `bytes ${start}-${end - 1}/${file.size}` },
      (chunkLoaded) => {
        if (onProgress) {
          const totalLoaded = start + chunkLoaded;
          onProgress(Math.min(99, Math.max(0, Math.round((totalLoaded / file.size) * 100))));
        }
      },
    );
  }
  onProgress?.(100);
}

function fileFormat(file: File): string {
  const extension = file.name.split(".").pop()?.trim();
  return extension ? extension.toUpperCase() : "BINARY";
}

export const capturedAssetsService = {
  async list(): Promise<CapturedAsset[]> {
    const [flights, persistedSensorDatasets] = await Promise.all([
      visibleFlights(),
      mediaApi.listSensorDatasets().catch(() => []),
    ]);
    const flightCodeById = new Map(flights.map((f) => [f.flight_session_id, f.flight_code]));
    const mediaGroups = await Promise.all(flights.map(async (flight) => {
      const items = await mediaApi.listMedia(flight.flight_session_id, { per_page: 100 });
      return items.map((item) => mediaEntity(item, flight.flight_code));
    }));
    const persistedSensors = persistedSensorDatasets.map((item) =>
      sensorEntity(item, item.flight_code ?? flightCodeById.get(item.flight_session_id) ?? "—", item.file_size_bytes ?? undefined),
    );
    const seen = new Set(persistedSensors.map((s) => s.id));
    const extras = [...finalizedSensorDatasets.values()].filter((s) => !seen.has(s.id));
    return [...mediaGroups.flat(), ...persistedSensors, ...extras];
  },

  async upload(input: CapturedUploadInput, _actor?: Actor): Promise<{ id: string; failed: boolean; asset: CapturedAsset }> {
    if (input.entity === "photogrammetry_products") {
      throw new Error("Photogrammetry-product upload is not exposed by the Laravel API.");
    }
    const flight = input.flightSessionId
      ? { flight_session_id: input.flightSessionId, flight_code: input.flightCode }
      : await findFlightByCode(input.flightCode);

    if (input.entity === "media_assets") {
      const isVideo = isVideoFile(input.file.name, input.file.type);
      const imageMime = imageMimeType(input.file.name);
      const supportedVideoExts = [".mp4", ".mov", ".avi", ".webm", ".mkv", ".m4v"];

      const isRecognizedVideo = !input.imageOnly && !imageMime
        && (isVideo || supportedVideoExts.some((ext) => input.file.name.toLowerCase().endsWith(ext)));
      if (input.file.size === 0) {
        throw new Error("The selected file is empty.");
      }
      if (!isRecognizedVideo && !imageMime) {
        throw new Error(unsupportedImageType);
      }

      let metadata: Record<string, unknown> = {
        ...(input.altitude !== undefined ? { altitude_m: input.altitude } : {}),
        ...(input.resolution ? { resolution: input.resolution } : {}),
      };

      let captureLocation = pointFromLocation(input.location);
      if (captureLocation && (!isRecognizedVideo || !input.srtFile)) {
        metadata = {
          ...metadata,
          location_source: "manual",
        };
      }

      if (isRecognizedVideo && input.srtFile) {
        const srtText = await input.srtFile.text();
        const srtParsed = parseSrtContent(srtText);
        if (srtParsed.valid && srtParsed.centerCoordinates) {
          if (!captureLocation) {
            captureLocation = {
              type: "Point",
              coordinates: [
                srtParsed.centerCoordinates.longitude,
                srtParsed.centerCoordinates.latitude,
              ],
            };
          }
          metadata = {
            ...metadata,
            srt_file_name: input.srtFile.name,
            has_srt_telemetry: true,
            telemetry_points_count: srtParsed.pointsCount,
            altitude_meters: srtParsed.centerCoordinates.altitude ?? input.altitude,
            telemetry_summary: srtParsed.summary,
          };
        }
      }

      const fileType = isRecognizedVideo ? "video" : "image";
      const mimeType = imageMime ?? (input.file.type || "video/mp4");

      const session = await mediaApi.initiateMediaUpload(flight.flight_session_id, {
        file_name: input.file.name,
        file_type: fileType,
        mime_type: mimeType,
        file_size_bytes: input.file.size,
        capture_location: captureLocation,
        metadata,
      }, generateUuid());
      await uploadBytes(session.upload_url, input.file, input.onProgress);
      const finalized = await mediaApi.finalizeMediaUpload(session.upload_id, {}, generateUuid());
      const asset = mediaEntity(finalized, flight.flight_code);
      return { id: asset.id, failed: false, asset };
    }

    if (!input.sensorId || !input.datasetType) throw new Error("Select a registered sensor and dataset type.");
    const isE57 = /\.e57$/i.test(input.file.name);
    const session = await mediaApi.initiateSensorUpload(flight.flight_session_id, {
      file_name: input.file.name,
      dataset_type: isE57 ? "lidar_point_cloud" : input.datasetType,
      file_format: isE57 ? "E57" : fileFormat(input.file),
      sensor_id: input.sensorId,
      file_size_bytes: input.file.size,
      spatial_reference: isE57 ? "LOCAL-E57" : "EPSG:4326",
      metadata: {
        ...(input.altitude !== undefined ? { altitude_m: input.altitude } : {}),
        ...(input.location.trim() ? { capture_location_note: input.location.trim() } : {}),
      },
    }, generateUuid());
    await uploadBytes(session.upload_url, input.file, input.onProgress);
    const finalized = await mediaApi.finalizeSensorUpload(session.upload_id, {}, generateUuid());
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
