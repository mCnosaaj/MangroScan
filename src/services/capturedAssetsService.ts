import type { Point } from "geojson";
import { mediaApi, type MediaResource, type SensorDatasetResource } from "../api/media";
import { operationsApi, type FlightResource } from "../api/operations";
import type { CapturedAsset } from "../types";
import { formatLatLng, parseLatLng } from "../utils/geo";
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

async function resolveFlight(flightCode: string, flightSessionId?: string): Promise<FlightResource> {
  if (flightSessionId) {
    try {
      const detail = await operationsApi.getFlight(flightSessionId);
      if (detail?.flight) return detail.flight;
    } catch {
      // Fallback to code search
    }
  }
  return findFlightByCode(flightCode);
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

  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    if (file.type) {
      xhr.setRequestHeader("Content-Type", file.type);
    }

    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          const percent = Math.min(
            99,
            Math.max(0, Math.round((event.loaded / event.total) * 100))
          );
          onProgress(percent);
        }
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
      } else {
        reject(
          new Error(
            `Private storage rejected the file upload (HTTP ${xhr.status})${
              xhr.responseText ? `: ${xhr.responseText}` : ""
            }`
          )
        );
      }
    };

    xhr.onerror = () => {
      reject(new Error("Network error during file upload to storage target."));
    };

    xhr.ontimeout = () => {
      reject(new Error("File upload to storage target timed out."));
    };

    xhr.send(file);
  });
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
    const flight = await resolveFlight(input.flightCode, input.flightSessionId);
    if (input.entity === "photogrammetry_products") {
      throw new Error("Photogrammetry-product upload is not exposed by the Laravel API.");
    }

    if (input.entity === "media_assets") {
      const isVideo = isVideoFile(input.file.name, input.file.type);
      const supportedImageMimes = ["image/jpeg", "image/png", "image/tiff", "image/webp"];
      const supportedVideoExts = [".mp4", ".mov", ".avi", ".webm", ".mkv", ".m4v"];

      const isRecognizedVideo =
        isVideo ||
        supportedVideoExts.some((ext) => input.file.name.toLowerCase().endsWith(ext));
      const isRecognizedImage =
        supportedImageMimes.includes(input.file.type) ||
        [".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp"].some((ext) =>
          input.file.name.toLowerCase().endsWith(ext)
        );

      if (!isRecognizedVideo && !isRecognizedImage) {
        throw new Error("MEDIA-02 accepts JPEG, PNG, TIFF, WebP images, or MP4, MOV, WebM, AVI videos.");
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
      const mimeType = input.file.type || (isRecognizedVideo ? "video/mp4" : "image/jpeg");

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
    const session = await mediaApi.initiateSensorUpload(flight.flight_session_id, {
      file_name: input.file.name,
      dataset_type: input.datasetType,
      file_format: fileFormat(input.file),
      sensor_id: input.sensorId,
      file_size_bytes: input.file.size,
      spatial_reference: "EPSG:4326",
      metadata: input.altitude !== undefined ? { altitude_m: input.altitude } : undefined,
    }, generateUuid());
    await uploadBytes(session.upload_url, input.file);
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
