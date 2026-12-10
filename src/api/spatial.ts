import { apiClient, apiConfigError, ApiError } from "./client";
import type { SensorDatasetDetailResource } from "./media";
import { apiTokenStore } from "./tokenStore";
import type {
  SpatialDatasetAnalysis,
  SpatialManifestResponse,
  SpatialPointCloudManifest,
  SpatialScene,
  SpatialSceneObservationsResponse,
  SpatialTreeInstancesPreviewResponse,
  SpatialTreeRecord,
} from "../components/spatial/spatialViewerTypes";

interface Envelope<T> {
  data: T;
  meta?: Record<string, unknown>;
}

const configuredBaseUrl = (import.meta.env?.VITE_API_BASE_URL ?? "").trim().replace(/\/+$/, "");

function spatialBasePath(sensorDatasetId: string): string {
  return `/sensor-datasets/${encodeURIComponent(sensorDatasetId)}/spatial`;
}

function normalizeAssetPath(assetPath: string): string {
  return assetPath.replace(/^\/+/, "");
}

async function fetchAuthenticatedAsset(sensorDatasetId: string, assetPath: string, timeoutMs = 90_000): Promise<Response> {
  if (apiConfigError || !configuredBaseUrl) {
    throw new ApiError(apiConfigError ?? "The MangroScan API is not configured.", { status: 0, code: "API_CONFIG" });
  }
  const token = apiTokenStore.getAccessToken();
  if (!token) {
    throw new ApiError("Your session is missing or expired. Sign in again to access spatial assets.", {
      status: 401,
      code: "UNAUTHENTICATED",
    });
  }

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${configuredBaseUrl}${spatialBasePath(sensorDatasetId)}/assets/${normalizeAssetPath(assetPath)}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "*/*",
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new ApiError(`Spatial asset request failed (HTTP ${response.status}).`, {
        status: response.status,
        code: "SPATIAL_ASSET_ERROR",
      });
    }
    return response;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export const spatialApi = {
  async processDataset(sensorDatasetId: string, options: { force?: boolean } = {}) {
    return apiClient.request<Envelope<SensorDatasetDetailResource>>(
      `${spatialBasePath(sensorDatasetId)}/process`,
      { method: "POST", body: options.force ? { force: true } : {} },
    );
  },

  async getStatus(sensorDatasetId: string): Promise<SensorDatasetDetailResource> {
    const response = await apiClient.request<Envelope<SensorDatasetDetailResource>>(
      `${spatialBasePath(sensorDatasetId)}/status`,
    );
    return response.data;
  },

  async getManifest(sensorDatasetId: string): Promise<SpatialManifestResponse> {
    const response = await apiClient.request<Envelope<SpatialManifestResponse>>(
      `${spatialBasePath(sensorDatasetId)}/manifest`,
    );
    return response.data;
  },

  async getAnalysis(sensorDatasetId: string): Promise<SpatialDatasetAnalysis> {
    const response = await apiClient.request<Envelope<SpatialDatasetAnalysis>>(
      `${spatialBasePath(sensorDatasetId)}/analysis`,
      { timeoutMs: 45_000 },
    );
    return response.data;
  },

  async getScenes(sensorDatasetId: string): Promise<SpatialScene[]> {
    const response = await apiClient.request<{ scenes: SpatialScene[] }>(
      `${spatialBasePath(sensorDatasetId)}/scenes`,
    );
    return response.scenes;
  },

  async getSceneObservations(sensorDatasetId: string, sceneId: string): Promise<SpatialSceneObservationsResponse> {
    return apiClient.request<SpatialSceneObservationsResponse>(
      `${spatialBasePath(sensorDatasetId)}/scenes/${encodeURIComponent(sceneId)}/tree-observations`,
      { timeoutMs: 45_000 },
    );
  },

  async getPointCloud(sensorDatasetId: string): Promise<SpatialPointCloudManifest> {
    return apiClient.request<SpatialPointCloudManifest>(
      `${spatialBasePath(sensorDatasetId)}/point-cloud`,
    );
  },

  async getTrees(sensorDatasetId: string): Promise<SpatialTreeRecord[]> {
    const response = await apiClient.request<{ trees: SpatialTreeRecord[] }>(
      `${spatialBasePath(sensorDatasetId)}/trees`,
    );
    return response.trees;
  },

  async getTree(sensorDatasetId: string, treeId: string): Promise<SpatialTreeRecord> {
    return apiClient.request<SpatialTreeRecord>(
      `${spatialBasePath(sensorDatasetId)}/trees/${encodeURIComponent(treeId)}`,
    );
  },

  async getTreeInstancesPreview(sensorDatasetId: string): Promise<SpatialTreeInstancesPreviewResponse> {
    return apiClient.request<SpatialTreeInstancesPreviewResponse>(
      `${spatialBasePath(sensorDatasetId)}/tree-instances-preview`,
      { timeoutMs: 45_000 },
    );
  },

  async fetchAssetArrayBuffer(sensorDatasetId: string, assetPath: string): Promise<ArrayBuffer> {
    const response = await fetchAuthenticatedAsset(sensorDatasetId, assetPath, 120_000);
    return response.arrayBuffer();
  },

  async fetchAssetBlobUrl(sensorDatasetId: string, assetPath: string): Promise<string> {
    const response = await fetchAuthenticatedAsset(sensorDatasetId, assetPath, 60_000);
    const blob = await response.blob();
    return URL.createObjectURL(blob);
  },

  async measureHeight(
    sensorDatasetId: string,
    treeId: string,
    payload: {
      base_endpoint_m?: [number, number, number] | null;
      top_endpoint_m?: [number, number, number] | null;
      coverage_reviewed?: boolean;
    } = {},
  ): Promise<SpatialTreeRecord> {
    return apiClient.request<SpatialTreeRecord>(
      `${spatialBasePath(sensorDatasetId)}/trees/${encodeURIComponent(treeId)}/measure-height`,
      { method: "POST", body: payload, timeoutMs: 60_000 },
    );
  },

  async measureDiameter(
    sensorDatasetId: string,
    treeId: string,
    payload: { elevation_m?: number; search_sections?: boolean } = {},
  ): Promise<SpatialTreeRecord> {
    return apiClient.request<SpatialTreeRecord>(
      `${spatialBasePath(sensorDatasetId)}/trees/${encodeURIComponent(treeId)}/measure-diameter`,
      { method: "POST", body: payload, timeoutMs: 90_000 },
    );
  },

  async assignSpecies(
    sensorDatasetId: string,
    treeId: string,
    payload: {
      scientific_name: string | null;
      common_name?: string | null;
      taxonomic_level: string;
      identification_method: string;
      identification_status: string;
      qualitative_confidence: string;
      visual_evidence: string[];
      image_references: string[];
      notes: string | null;
      verification_status: string;
      source: string;
    },
  ): Promise<SpatialTreeRecord> {
    return apiClient.request<SpatialTreeRecord>(
      `${spatialBasePath(sensorDatasetId)}/trees/${encodeURIComponent(treeId)}/species`,
      { method: "PUT", body: payload, timeoutMs: 45_000 },
    );
  },

  async recalculateAge(sensorDatasetId: string, treeId: string): Promise<SpatialTreeRecord> {
    return apiClient.request<SpatialTreeRecord>(
      `${spatialBasePath(sensorDatasetId)}/trees/${encodeURIComponent(treeId)}/age`,
      { method: "POST", body: {}, timeoutMs: 45_000 },
    );
  },
};

